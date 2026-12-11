import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import { http, HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import { SocialLinkProvider } from '@/modules/user/features/settings/data-providers';
import type { SocialLinkFailureKind } from '@/modules/user/features/settings/types/social-link';
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildAppConfigReader, buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import container from '@tests/utils/shell-container';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import DeadlineFetchAdapter from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';
import type { HttpsClient } from '@vilnacrm/platform-module/https-client/types';
import sessionStore from '@vilnacrm/platform-module/session';

import server, { userServiceGraphql } from '../../../../mocks/server';

interface Answered {
  readonly variables: Readonly<Record<string, unknown>>;
  readonly authorization: string | null;
}

interface Started {
  readonly url: string;
  readonly body: string;
  readonly authorization: string | null;
  readonly credentials: RequestCredentials;
}

const provider = container.resolve<SocialLinkProvider>(AUTH_TOKENS.SocialLinkProvider);

const client = container.resolve<ApolloClient<NormalizedCacheObject>>(AUTH_TOKENS.ApolloClient);

const START_URL = new UserServiceApiUrl(buildAppConfigReader()).resolve(
  '/api/social-identities/:provider/link'
);

const { signal } = new AbortController();
const authorizationUrl = 'https://provider.example/authorize?state=abc';

const unlink = (caller: AbortSignal = signal): Promise<unknown> =>
  provider.unlink('google', caller);

const start = (caller: AbortSignal = signal): Promise<unknown> => provider.start('google', caller);

const answerUnlink = (respond: () => Response): Answered[] => {
  const answered: Answered[] = [];
  server.use(
    userServiceGraphql.mutation('UnlinkSocialIdentityUser', ({ variables, request }) => {
      answered.push({ variables, authorization: request.headers.get('authorization') });
      return respond();
    })
  );
  return answered;
};

const answerStart = (respond: () => Response): Started[] => {
  const started: Started[] = [];
  server.use(
    http.post(START_URL, async ({ request }) => {
      started.push({
        url: request.url,
        body: await request.text(),
        authorization: request.headers.get('authorization'),
        credentials: request.credentials,
      });
      return respond();
    })
  );
  return started;
};

const answerList = (respond: () => Response): Answered[] => {
  const answered: Answered[] = [];
  server.use(
    userServiceGraphql.query('SocialIdentities', ({ request, variables }) => {
      answered.push({ variables, authorization: request.headers.get('authorization') });
      return respond();
    })
  );
  return answered;
};

const listed = (names: readonly string[]): Response =>
  HttpResponse.json({
    data: {
      socialIdentities: { edges: names.map((name) => ({ node: { provider: name } })) },
    },
  });

const refused = (code: string, status = 403, message = 'refused'): Response =>
  HttpResponse.json({
    data: null,
    errors: [{ message, extensions: { code, status } }],
  });

const problem = (status: number, body: object): Response =>
  HttpResponse.json(
    { type: 'about:blank', title: 'An error occurred', status, ...body },
    { status, headers: { 'Content-Type': 'application/problem+json' } }
  );

const failed = (reason: SocialLinkFailureKind): object => ({ kind: 'failed', reason });

const listedOf = (items: readonly string[]): object => ({ kind: 'listed', linked: { items } });

const unavailable = { kind: 'failed', reason: 'unavailable' };

const unauthorized = (): Response =>
  new HttpResponse('{}', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Bearer', 'Content-Type': 'application/problem+json' },
  });

describe('SocialLinkProvider over the container clients (integration)', () => {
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
    expect(container.resolve(AUTH_TOKENS.SocialLinkProvider)).toBe(provider);
    expect(provider).toBeInstanceOf(SocialLinkProvider);
  });

  describe('the list', () => {
    it('reads the identities of the signed-in user every time, writing no cache', async () => {
      const write = jest.spyOn(client.cache, 'write');
      const answered = answerList(() => listed(['github', 'apple']));

      await expect(provider.linked(signal)).resolves.toEqual(listedOf(['github']));
      await expect(provider.linked(signal)).resolves.toEqual(listedOf(['github']));

      const read = { variables: { first: 10 }, authorization: `Bearer ${token}` };
      expect(answered).toEqual([read, read]);
      expect(write).not.toHaveBeenCalled();
    });

    it.each([
      [
        'empty edges among linked ones',
        { edges: [null, { node: null }, { node: { provider: 'google' } }] },
        ['google'],
      ],
      ['a connection without edges', { edges: null }, []],
      ['no connection', null, []],
    ])('reads %s', async (_name, socialIdentities, items) => {
      answerList(() => HttpResponse.json({ data: { socialIdentities } }));

      await expect(provider.linked(signal)).resolves.toEqual(listedOf(items));
    });

    it('answers a second read of its own when the first was aborted', async () => {
      answerList(() => listed(['github']));
      const controller = new AbortController();

      const first = provider.linked(controller.signal);
      const second = provider.linked(signal);
      controller.abort();

      await expect(first).resolves.toEqual(unavailable);
      await expect(second).resolves.toEqual(listedOf(['github']));
    });

    it.each([
      ['a network failure', (): Response => HttpResponse.error()],
      ['a GraphQL error', (): Response => refused('ANYTHING')],
      ['a malformed list', (): Response => HttpResponse.json({ data: {} })],
    ])('answers unavailable for %s', async (_name, respond) => {
      answerList(respond);

      await expect(provider.linked(signal)).resolves.toEqual(unavailable);
    });

    it('ends the session and answers session_ended for a read refused with a 401', async () => {
      answerList(unauthorized);

      await expect(provider.linked(signal)).resolves.toEqual({
        kind: 'failed',
        reason: 'session_ended',
      });
      expect(sessionStore.token()).toBeNull();
    });
  });

  describe('the start', () => {
    it('posts once with the bearer token, an empty body and cookies included', async () => {
      const started = answerStart(() => HttpResponse.json({ authorization_url: authorizationUrl }));

      await expect(start()).resolves.toEqual({ kind: 'started', authorizationUrl });

      expect(started).toEqual([
        {
          url: START_URL.replace(':provider', 'google'),
          body: '{}',
          authorization: `Bearer ${token}`,
          credentials: 'include',
        },
      ]);
    });

    it.each([
      ['an old sign-in', problem(403, { detail: 'Re-authentication required.' }), 'reauthenticate'],
      [
        'a missing second factor',
        problem(403, { detail: 'Two-factor code required.' }),
        'two_factor',
      ],
      ['a wrong second factor', problem(401, { detail: 'Invalid two-factor code.' }), 'two_factor'],
      [
        'a provider already linked',
        problem(409, { detail: 'Linked.', error_code: 'provider_already_linked' }),
        'provider_linked',
      ],
      ['the rate limit', problem(429, { detail: 'Rate limit exceeded.' }), 'unavailable'],
      ['a server failure', new HttpResponse('{}', { status: 503 }), 'unavailable'],
      ['an unsupported provider', problem(400, { error_code: 'unsupported_provider' }), 'generic'],
      ['a script URL', HttpResponse.json({ authorization_url: 'javascript:alert(1)' }), 'generic'],
    ] as const)('answers %s with %s, without a retry', async (_name, response, reason) => {
      const started = answerStart(() => response.clone());

      await expect(start()).resolves.toEqual(failed(reason));
      expect(started).toHaveLength(1);
    });

    it('ends the session and shows nothing for a 401 to the session that started', async () => {
      answerStart(() => problem(401, { detail: 'Authentication required.' }));

      await expect(start()).resolves.toEqual({ kind: 'aborted' });
      expect(sessionStore.token()).toBeNull();
    });

    it('keeps a newer session when a 401 arrives for the token it replaced', async () => {
      const newer = buildToken();
      answerStart(() => {
        useAuthStore.setState(CLEARED_AUTH_STATE);
        sessionStore.establish({ token: newer, refreshToken: null });
        return problem(401, { detail: 'Authentication required.' });
      });

      await expect(start()).resolves.toEqual(failed('unavailable'));
      expect(sessionStore.token()).toBe(newer);
    });

    it('sends no Authorization header once the session has no token', async () => {
      useAuthStore.setState(CLEARED_AUTH_STATE);
      sessionStore.seed(null);
      const started = answerStart(() => HttpResponse.json({ authorization_url: authorizationUrl }));

      await start();

      expect(started.map(({ authorization }) => authorization)).toEqual([null]);
    });

    it('answers a start without a body as a generic failure', async () => {
      answerStart(() => new HttpResponse(null, { status: 204 }));

      await expect(start()).resolves.toEqual(failed('generic'));
    });

    it('reads a refusal whose body is not a problem by its status alone', async () => {
      answerStart(
        () =>
          new HttpResponse('Forbidden', { status: 403, headers: { 'Content-Type': 'text/plain' } })
      );

      await expect(start()).resolves.toEqual(failed('reauthenticate'));
    });

    it('reports a start failure that is not an HTTP answer and fails generically', async () => {
      jest
        .spyOn(container.resolve<HttpsClient>(HTTP_TOKENS.HttpsClient), 'post')
        .mockRejectedValueOnce(new TypeError('broken'));

      await expect(start()).resolves.toEqual(failed('generic'));
    });

    it('answers an unreachable service as unavailable, without a retry', async () => {
      const started = answerStart(() => HttpResponse.error());

      await expect(start()).resolves.toEqual(failed('unavailable'));
      expect(started).toHaveLength(1);
    });

    it('answers aborted for a caller that gave up, sending nothing', async () => {
      const started = answerStart(() => HttpResponse.json({ authorization_url: authorizationUrl }));
      const controller = new AbortController();
      controller.abort();

      await expect(start(controller.signal)).resolves.toEqual({ kind: 'aborted' });
      expect(started).toHaveLength(0);
    });
  });

  describe('the popup return', () => {
    it.each([
      ['linked', { kind: 'changed' }],
      ['cancelled', failed('cancelled')],
      ['link_session_ended', failed('expired')],
      ['provider_already_linked', failed('provider_linked')],
      ['provider_account_already_linked', failed('already_linked')],
      ['provider_unavailable', failed('unavailable')],
      ['unverified_provider_email', failed('generic')],
      [null, failed('generic')],
    ])('reads %s as %j', (result, outcome) => {
      expect(provider.returned(result)).toEqual(outcome);
    });
  });

  describe('the unlink', () => {
    it('unlinks with the token, the provider and a mutation id, writing no cache', async () => {
      const write = jest.spyOn(client.cache, 'write');
      const answered = answerUnlink(() =>
        HttpResponse.json({ data: { unlinkSocialIdentityUser: { user: { success: true } } } })
      );

      await expect(unlink()).resolves.toEqual({ kind: 'changed' });

      expect(answered).toEqual([
        {
          authorization: `Bearer ${token}`,
          variables: { input: { provider: 'google', clientMutationId: expect.any(String) } },
        },
      ]);
      expect(write).not.toHaveBeenCalled();
    });

    it.each([
      ['LAST_SIGN_IN_METHOD', 409, 'refused', 'last_method'],
      ['REAUTHENTICATION_REQUIRED', 403, 'refused', 'reauthenticate'],
      ['FORBIDDEN', 403, 'Two-factor code required.', 'two_factor'],
      ['FORBIDDEN', 403, 'Access Denied.', 'generic'],
      ['TWO_FACTOR_CODE_INVALID', 401, 'refused', 'two_factor'],
      ['SOMETHING_ELSE', 400, 'refused', 'generic'],
    ] as const)(
      'answers the refusal %s (%s, %j) with %s, once',
      async (code, status, message, reason) => {
        const answered = answerUnlink(() => refused(code, status, message));

        await expect(unlink()).resolves.toEqual(failed(reason));
        expect(answered).toHaveLength(1);
      }
    );

    it('answers a provider that is no longer linked as unlinked', async () => {
      answerUnlink(() => refused('SOCIAL_IDENTITY_NOT_FOUND', 404));

      await expect(unlink()).resolves.toEqual({ kind: 'changed' });
    });

    it.each([
      ['HTTP 503', (): Response => new HttpResponse('{}', { status: 503 }), 'unavailable'],
      ['HTTP 429', (): Response => new HttpResponse('{}', { status: 429 }), 'unavailable'],
      ['HTTP 400', (): Response => new HttpResponse('{}', { status: 400 }), 'generic'],
      ['a network failure', (): Response => HttpResponse.error(), 'unavailable'],
      ['an empty answer', (): Response => HttpResponse.json({ data: null }), 'generic'],
      [
        'an unsuccessful answer',
        (): Response =>
          HttpResponse.json({ data: { unlinkSocialIdentityUser: { user: { success: false } } } }),
        'generic',
      ],
    ] as const)('answers %s with %s, without a retry', async (_name, respond, reason) => {
      const answered = answerUnlink(respond);

      await expect(unlink()).resolves.toEqual(failed(reason));
      expect(answered).toHaveLength(1);
    });

    it('ends the session and shows nothing for a transport 401', async () => {
      answerUnlink(unauthorized);

      await expect(unlink()).resolves.toEqual({ kind: 'aborted' });
      expect(sessionStore.token()).toBeNull();
    });

    it('answers a deadline as unavailable', async () => {
      jest
        .spyOn(DeadlineFetchAdapter.prototype, 'fetch')
        .mockRejectedValueOnce(new HttpError({ status: 0, message: 'Request timed out' }));

      await expect(unlink()).resolves.toEqual(failed('unavailable'));
    });

    it('answers aborted for a caller that gave up', async () => {
      answerUnlink(() => HttpResponse.json({ data: null }));
      const controller = new AbortController();
      controller.abort();

      await expect(unlink(controller.signal)).resolves.toEqual({ kind: 'aborted' });
    });
  });
});
