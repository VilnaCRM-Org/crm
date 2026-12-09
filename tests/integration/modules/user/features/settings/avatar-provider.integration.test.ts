import { http, HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import { AvatarProvider } from '@/modules/user/features/settings/data-providers';
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import useSessionState from '@/platform/features/session/hooks/use-session-state';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import {
  buildAppConfigReader,
  buildAvatarFile,
  buildAvatarUrl,
  buildToken,
  buildUserId,
  buildUserIri,
} from '@tests/builders';
import { assertInstanceOf } from '@tests/utils/assert-result';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import container from '@tests/utils/shell-container';
import UnseenFailureReporter from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';
import sessionStore from '@vilnacrm/crm-platform/session';

import { answerProfileOperation } from '../../../../mocks/profile-operations';
import server from '../../../../mocks/server';
import { answerRefresh } from '../../../../mocks/sign-in-operations';

interface Uploaded {
  readonly url: string;
  readonly contentType: string | null;
  readonly authorization: string | null;
  readonly part: FormDataEntryValue | null;
}

const provider = container.resolve<AvatarProvider>(AUTH_TOKENS.AvatarProvider);

const UPLOAD_URL = new UserServiceApiUrl(buildAppConfigReader()).resolve('/api/users/:id/avatar');

const { signal } = new AbortController();

const answerUpload = (respond: () => Response): Uploaded[] => {
  const uploaded: Uploaded[] = [];
  server.use(
    http.post(UPLOAD_URL, async ({ request }) => {
      const contentType = request.headers.get('content-type');
      const authorization = request.headers.get('authorization');
      const part = (await request.formData()).get('avatar');
      uploaded.push({ url: request.url, contentType, authorization, part });
      return respond();
    })
  );
  return uploaded;
};

const problem = (status: number): Response =>
  HttpResponse.json(
    { type: `/errors/${status}`, title: 'An error occurred', status },
    { status, headers: { 'Content-Type': 'application/problem+json' } }
  );

const failed = (reason: string): object => ({ kind: 'failed', reason });

describe('AvatarProvider over the container clients (integration)', () => {
  const token = buildToken();

  beforeEach(() => {
    resetClientStores();
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.establish({ token, refreshToken: null });
  });

  afterEach(() => {
    server.resetHandlers();
    jest.restoreAllMocks();
  });

  afterAll(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
  });

  it('resolves one singleton of the provider class', () => {
    expect(container.resolve(AUTH_TOKENS.AvatarProvider)).toBe(provider);
    expect(provider).toBeInstanceOf(AvatarProvider);
  });

  describe('the upload', () => {
    it('posts the file once as multipart with the bearer token and adopts its URL', async () => {
      const userId = buildUserId();
      const avatarUrl = buildAvatarUrl();
      const file = buildAvatarFile();
      const uploaded = answerUpload(() => HttpResponse.json({ id: userId, avatarUrl }));

      await expect(
        provider.change({ kind: 'upload', userId: `/api/users/${userId}`, file }, signal)
      ).resolves.toEqual({ kind: 'changed', avatarUrl });

      expect(uploaded).toHaveLength(1);
      expect(uploaded[0]?.url).toBe(UPLOAD_URL.replace(':id', userId));
      expect(uploaded[0]?.authorization).toBe(`Bearer ${token}`);
      expect(uploaded[0]?.contentType).toMatch(/^multipart\/form-data; boundary=/u);
      const part = uploaded[0]?.part;
      assertInstanceOf(part, File);
      expect(part.size).toBe(file.size);
      expect(part.type).toBe(file.type);
    });

    it.each([
      [413, 'too_large'],
      [422, 'invalid'],
      [429, 'rate_limited'],
      [503, 'unavailable'],
      [500, 'transient'],
    ])('answers a %s with %s, posting it only once', async (status, reason) => {
      const uploaded = answerUpload(() => problem(status));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed(reason));
      expect(uploaded).toHaveLength(1);
    });

    it('answers a network failure with transient', async () => {
      server.use(http.post(UPLOAD_URL, () => HttpResponse.error()));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('transient'));
    });

    it('reports a refused upload it has no message for, as rejected', async () => {
      const report = jest.spyOn(UnseenFailureReporter.prototype, 'report');
      answerUpload(() => problem(415));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('rejected'));
      expect(report).toHaveBeenCalledWith(expect.anything(), {
        source: 'settings:avatar',
        stage: 'upload',
      });
    });

    it('posts without an Authorization header when no one is signed in', async () => {
      useAuthStore.setState(CLEARED_AUTH_STATE);
      sessionStore.seed(null);
      const uploaded = answerUpload(() => problem(401));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('session_ended'));
      expect(uploaded[0]?.authorization).toBeNull();
    });

    it('answers an upload answered with no user as rejected', async () => {
      answerUpload(() => new HttpResponse(null, { status: 204 }));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('rejected'));
    });

    it('answers an upload the caller aborted with transient', async () => {
      server.use(http.post(UPLOAD_URL, () => HttpResponse.json({ avatarUrl: null })));
      const controller = new AbortController();
      controller.abort();

      await expect(
        provider.change(
          { kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() },
          controller.signal
        )
      ).resolves.toEqual(failed('transient'));
    });

    it('answers an upload refused with a 401 as transient once the session refreshed', async () => {
      const rotated = buildToken();
      useSessionState.setState({ refreshToken: buildToken() });
      answerRefresh(() =>
        HttpResponse.json({
          data: {
            refreshTokenUser: { user: { accessToken: rotated, refreshToken: buildToken() } },
          },
        })
      );
      answerUpload(() => problem(401));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('transient'));
      expect(sessionStore.token()).toBe(rotated);
    });

    it('ends the session for an upload refused with a 401', async () => {
      answerUpload(() => problem(401));

      await expect(
        provider.change({ kind: 'upload', userId: buildUserIri(), file: buildAvatarFile() }, signal)
      ).resolves.toEqual(failed('session_ended'));
      expect(sessionStore.token()).toBeNull();
    });
  });

  describe('the removal', () => {
    it('removes the photo through GraphQL for the signed-in user', async () => {
      const userId = buildUserIri();
      const answered = answerProfileOperation('RemoveAvatarUser', {
        respond: () =>
          HttpResponse.json({
            data: { removeAvatarUser: { user: { id: userId, avatarUrl: null } } },
          }),
      });

      await expect(provider.change({ kind: 'remove', userId }, signal)).resolves.toEqual({
        kind: 'changed',
        avatarUrl: null,
      });
      expect(answered).toHaveLength(1);
      expect(answered[0]?.variables).toMatchObject({ input: { id: userId } });
      expect(answered[0]?.authorization).toBe(`Bearer ${token}`);
    });

    it.each([
      ['UNAUTHENTICATED', 401, 'session_ended'],
      ['TOO_MANY_REQUESTS', 429, 'rate_limited'],
    ])('answers a refusal coded %s with %s', async (code, status, reason) => {
      answerProfileOperation('RemoveAvatarUser', {
        respond: () =>
          HttpResponse.json({
            data: null,
            errors: [{ message: 'refused', extensions: { code, status } }],
          }),
      });

      await expect(
        provider.change({ kind: 'remove', userId: buildUserIri() }, signal)
      ).resolves.toEqual(failed(reason));
    });

    it.each([
      ['no payload', { removeAvatarUser: null }],
      ['no user', { removeAvatarUser: { user: null } }],
    ])('answers a removal with %s as rejected', async (_name, data) => {
      answerProfileOperation('RemoveAvatarUser', { respond: () => HttpResponse.json({ data }) });

      await expect(
        provider.change({ kind: 'remove', userId: buildUserIri() }, signal)
      ).resolves.toEqual(failed('rejected'));
    });

    it('reports a refusal it has no message for, as rejected', async () => {
      const report = jest.spyOn(UnseenFailureReporter.prototype, 'report');
      answerProfileOperation('RemoveAvatarUser', {
        respond: () =>
          HttpResponse.json({
            data: null,
            errors: [{ message: 'refused', extensions: { code: 'SOMETHING_ELSE', status: 400 } }],
          }),
      });

      await expect(
        provider.change({ kind: 'remove', userId: buildUserIri() }, signal)
      ).resolves.toEqual(failed('rejected'));
      expect(report).toHaveBeenCalledWith(expect.anything(), {
        source: 'settings:avatar',
        stage: 'remove',
      });
    });

    it('answers a network failure with transient and reports nothing', async () => {
      const report = jest.spyOn(UnseenFailureReporter.prototype, 'report');
      answerProfileOperation('RemoveAvatarUser', { respond: () => HttpResponse.error() });

      await expect(
        provider.change({ kind: 'remove', userId: buildUserIri() }, signal)
      ).resolves.toEqual(failed('transient'));
      expect(report).not.toHaveBeenCalled();
    });
  });
});
