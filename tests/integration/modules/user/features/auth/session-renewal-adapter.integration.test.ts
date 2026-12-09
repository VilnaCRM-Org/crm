import { HttpResponse } from 'msw';

import '../../../../setup';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import { AuthProviderLoader } from '@auth/stores';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import container from '@tests/utils/shell-container';
import type { RejectableSession } from '@vilnacrm/crm-platform/routes';
import sessionStore from '@vilnacrm/crm-platform/session';

import server from '../../../../mocks/server';
import { answerRefresh } from '../../../../mocks/sign-in-operations';

const rotated = (accessToken: string, refreshToken: string): Response =>
  HttpResponse.json({ data: { refreshTokenUser: { user: { accessToken, refreshToken } } } });

const refused = (): Response =>
  HttpResponse.json({
    data: null,
    errors: [
      { message: 'Invalid refresh token.', extensions: { code: 'UNAUTHORIZED', status: 401 } },
    ],
  });

const seedSession = (): string => {
  const token = buildToken();
  useAuthStore.setState(CLEARED_AUTH_STATE);
  sessionStore.establish({ token, refreshToken: buildToken() });
  return token;
};

describe('the session renewal adapter over the container (integration)', () => {
  beforeEach(() => {
    sessionStore.provide(sessionRenewalAdapter);
  });

  afterEach(() => {
    sessionRenewalProvider.provide(null);
    server.resetHandlers();
    jest.restoreAllMocks();
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
  });

  it('refreshes the session behind a rejected current token', async () => {
    const token = seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    const answered = answerRefresh(() => rotated(next.token, next.refreshToken));

    await expect(sessionStore.rejected(token)).resolves.toBe('refreshed');

    expect(answered).toHaveLength(1);
    expect(sessionStore.token()).toBe(next.token);
  });

  it('sends one refresh for two concurrent rejections and establishes its token', async () => {
    const token = seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    const answered = answerRefresh(() => rotated(next.token, next.refreshToken));

    await expect(
      Promise.all([sessionStore.rejected(token), sessionStore.rejected(token)])
    ).resolves.toEqual(['refreshed', 'refreshed']);

    expect(answered).toHaveLength(1);
    expect(sessionStore.token()).toBe(next.token);
    expect(sessionStore.refreshToken()).toBe(next.refreshToken);
  });

  it('ends the session when the refresh behind a rejected token is refused', async () => {
    const token = seedSession();
    answerRefresh(refused);

    await expect(sessionStore.rejected(token)).resolves.toBe('refused');

    expect(sessionStore.token()).toBeNull();
  });

  it('keeps a session that already moved past the rejected token, without a request', async () => {
    const token = seedSession();
    const answered = answerRefresh(() => rotated(buildToken(), buildToken()));

    await expect(sessionStore.rejected(buildToken())).resolves.toBe('refreshed');

    expect(answered).toHaveLength(0);
    expect(sessionStore.token()).toBe(token);
  });

  it('renews through the session link binding, which reaches the provider singleton', async () => {
    const token = seedSession();
    answerRefresh(refused);
    const renewal = container.resolve<RejectableSession>(AUTH_TOKENS.SessionRenewal);

    await expect(renewal.rejected(token)).resolves.toBe('refused');

    expect(sessionStore.token()).toBeNull();
  });

  it('rotates the session on a timed refresh', async () => {
    seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    answerRefresh(() => rotated(next.token, next.refreshToken));

    await expect(sessionRenewalAdapter.refresh()).resolves.toBe('refreshed');

    expect(sessionStore.token()).toBe(next.token);
  });

  it('rotates the session when the platform timer refreshes through the renewer', async () => {
    seedSession();
    const next = { token: buildToken(), refreshToken: buildToken() };
    answerRefresh(() => rotated(next.token, next.refreshToken));

    await expect(sessionRenewalProvider.refresh()).resolves.toBe('refreshed');

    expect(sessionStore.token()).toBe(next.token);
  });

  it('answers a timed refresh as refused, sending nothing, with no renewer', async () => {
    seedSession();
    sessionRenewalProvider.provide(null);
    const answered = answerRefresh(() => rotated(buildToken(), buildToken()));

    await expect(sessionRenewalProvider.refresh()).resolves.toBe('refused');

    expect(answered).toHaveLength(0);
  });

  it('settles a timed refresh with no session held as refused', async () => {
    const answered = answerRefresh(() => rotated(buildToken(), buildToken()));

    await expect(sessionRenewalAdapter.refresh()).resolves.toBe('refused');

    expect(answered).toHaveLength(0);
    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
  });

  it('answers refused when no session is held', async () => {
    await expect(sessionStore.rejected(buildToken())).resolves.toBe('refused');
  });

  it.each([
    ['a rejected token', (token: string): Promise<string> => sessionStore.rejected(token)],
    ['a timed refresh', (): Promise<string> => sessionRenewalAdapter.refresh()],
  ])(
    'keeps the session and answers transient for %s when the auth chunk cannot load',
    async (_name, call) => {
      const token = seedSession();
      jest
        .spyOn(AuthProviderLoader.prototype, 'resolve')
        .mockRejectedValue(new Error('chunk failed'));

      await expect(call(token)).resolves.toBe('transient');

      expect(sessionStore.token()).toBe(token);
    }
  );
});
