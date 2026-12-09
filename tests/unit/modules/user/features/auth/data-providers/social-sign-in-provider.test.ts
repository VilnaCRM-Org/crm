import 'reflect-metadata';

import { createStore, type StoreApi } from 'zustand';

import { SIGNED_OUT_SESSION } from '@/platform/features/session/hooks/use-session-state';
import { SessionStore } from '@/platform/features/session/stores/session-store';
import * as demoRestore from '@/platform/features/session/utils/sandbox-demo-restore-source';
import { SessionRenewalProvider } from '@/platform/features/session/utils/session-renewal-provider';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import type { RestSocialSignInRepository } from '@auth/repositories';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import type { AuthState } from '@auth/types/auth-store';
import type { SocialSignInDeps } from '@auth/types/social-sign-in/social-sign-in-deps';
import { buildToken, buildUserId } from '@tests/builders';
import { HttpError } from '@vilnacrm/crm-platform/https-client/http-error';
import type { SessionState } from '@vilnacrm/crm-platform/session/types';

const PARAMS = { code: 'code-1', state: 'state-1' };

interface Harness {
  provider: SocialSignInProvider;
  startUrl: jest.Mock;
  callbackUrl: jest.Mock;
  complete: jest.Mock;
  store: StoreApi<AuthState>;
  sessionState: StoreApi<SessionState>;
  sessionStore: SessionStore;
  setState: jest.SpyInstance;
  establish: jest.SpyInstance;
  record: jest.Mock;
  signedIn: jest.Mock;
  loginFailed: jest.Mock;
  signOut: jest.Mock;
}

const SIGNED_OUT: AuthState = { ...CLEARED_AUTH_STATE, recoveryCodesRemaining: 0 };

const setup = (earlierToken: string | null = null): Harness => {
  const startUrl = jest.fn();
  const callbackUrl = jest.fn();
  const complete = jest.fn();
  const store = createStore<AuthState>()(() => ({ ...SIGNED_OUT }));
  const sessionState = createStore<SessionState>()(() => ({
    ...SIGNED_OUT_SESSION,
    token: earlierToken,
  }));
  const sessionStore = new SessionStore(
    sessionState,
    new SessionRenewalProvider(),
    new demoRestore.SandboxDemoRestoreSource({ localStorage })
  );
  const setState = jest.spyOn(store, 'setState');
  const establish = jest.spyOn(sessionStore, 'establish');
  const record = jest.fn();
  const signedIn = jest.fn();
  const loginFailed = jest.fn();
  const signOut = jest.fn();
  const repository = { startUrl, callbackUrl, complete } as unknown as RestSocialSignInRepository;
  const deps = {
    authState: store,
    securitySignals: { signedIn, loginFailed },
    session: { token: () => earlierToken, signOut },
    sessionStore,
    signedOut: SIGNED_OUT,
    twoFactorStatus: { record },
  } as unknown as SocialSignInDeps;
  const provider = new SocialSignInProvider(repository, new SocialSignInTransformer(), deps);
  return {
    provider,
    startUrl,
    callbackUrl,
    complete,
    store,
    sessionState,
    sessionStore,
    setState,
    establish,
    record,
    signedIn,
    loginFailed,
    signOut,
  };
};

const stateExpired = (): HttpError =>
  new HttpError({
    status: 422,
    message: 'x',
    cause: { body: JSON.stringify({ status: 422, error_code: 'invalid_state' }) },
  });

const signedInBody = (accessToken = buildToken(), refreshToken = buildToken()): unknown => ({
  '2fa_enabled': false,
  access_token: accessToken,
  refresh_token: refreshToken,
});

const pendingBody = (pendingSessionId: string): unknown => ({
  '2fa_enabled': true,
  pending_session_id: pendingSessionId,
});

describe('SocialSignInProvider', () => {
  it('starts at the user-service start URL of the provider', () => {
    const { provider, startUrl } = setup();
    const url = 'https://api.example/api/auth/social/github';
    startUrl.mockReturnValue(url);

    expect(provider.start('github')).toEqual({ kind: 'redirect', authorizationUrl: url });
    expect(startUrl).toHaveBeenCalledWith('github');
  });

  it('forwards a linking popup to the user-service callback with the provider query', () => {
    const { provider, callbackUrl, complete, loginFailed } = setup();
    const url = 'https://api.example/api/auth/social/google/callback?code=c&state=s';
    const query = { code: 'c', state: 's', error: null };
    callbackUrl.mockReturnValue(url);

    expect(provider.forwardLink('google', query)).toEqual({
      kind: 'redirect',
      authorizationUrl: url,
    });
    expect(callbackUrl).toHaveBeenCalledWith('google', query);
    expect(complete).not.toHaveBeenCalled();
    expect(loginFailed).not.toHaveBeenCalled();
  });

  it('starts a clean session with the access token and marks it signed in', async () => {
    const { provider, complete, setState, establish, record, signedIn, loginFailed, signOut } =
      setup();
    const accessToken = buildToken();
    const refreshToken = buildToken();
    complete.mockResolvedValue(signedInBody(accessToken, refreshToken));
    const { signal } = new AbortController();

    await expect(provider.complete('google', PARAMS, signal)).resolves.toEqual({
      kind: 'signed-in',
    });

    expect(complete).toHaveBeenCalledWith('google', PARAMS, signal);
    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith(SIGNED_OUT);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith('disabled');
    expect(establish).toHaveBeenCalledTimes(1);
    expect(establish).toHaveBeenCalledWith({ token: accessToken, refreshToken });
    expect(setState.mock.invocationCallOrder[0]).toBeLessThan(
      record.mock.invocationCallOrder[0] ?? 0
    );
    expect(record.mock.invocationCallOrder[0]).toBeLessThan(
      establish.mock.invocationCallOrder[0] ?? 0
    );
    expect(signedIn).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
    expect(loginFailed).not.toHaveBeenCalled();
  });

  it('starts the pending challenge for a 2FA account, with no token', async () => {
    const { provider, complete, setState, establish, record, signedIn, signOut } = setup();
    const pendingSessionId = buildUserId();
    complete.mockResolvedValue(pendingBody(pendingSessionId));

    await expect(
      provider.complete('github', PARAMS, new AbortController().signal)
    ).resolves.toEqual({
      kind: 'two-factor',
      pendingSessionId,
    });
    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith({ ...SIGNED_OUT, pendingSessionId });
    expect(record).not.toHaveBeenCalled();
    expect(establish).not.toHaveBeenCalled();
    expect(signedIn).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ['a session', signedInBody('new-token')],
    ['a pending challenge', pendingBody('p-1')],
  ])('ends an earlier session before it starts %s', async (_label, completion) => {
    const { provider, complete, setState, signOut } = setup('earlier-token');
    complete.mockResolvedValue(completion);

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(
      setState.mock.invocationCallOrder[0] ?? 0
    );
  });

  type Change = (h: Harness) => void;

  const signedInElsewhere: Change = (h) =>
    h.sessionState.setState({ token: 'newer-token', refreshToken: null });
  const challengedElsewhere: Change = (h) =>
    h.store.setState({ pendingSessionId: 'newer-pending' });
  const signedOutAgain: Change = (h) => {
    h.sessionState.setState({ token: null, refreshToken: null });
    h.store.setState({ pendingSessionId: null });
  };

  it.each<[string, Change[]]>([
    ['a newer session', [signedInElsewhere]],
    ['a newer 2FA challenge', [challengedElsewhere]],
    ['a newer session that already ended', [signedInElsewhere, signedOutAgain]],
    ['a newer 2FA challenge that already ended', [challengedElsewhere, signedOutAgain]],
  ])('drops a completion overtaken by %s', async (_label, changes) => {
    const h = setup();
    const { provider, complete, setState, establish, signedIn, loginFailed, signOut } = h;
    complete.mockImplementation(() => {
      changes.forEach((change) => change(h));
      setState.mockClear();
      return Promise.resolve(signedInBody());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'aborted' });

    expect(setState).not.toHaveBeenCalled();
    expect(establish).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(signedIn).not.toHaveBeenCalled();
    expect(loginFailed).not.toHaveBeenCalled();
  });

  it('drops a completion during which the user signed out', async () => {
    const {
      provider,
      complete,
      sessionStore,
      setState,
      establish,
      signedIn,
      loginFailed,
      signOut,
    } = setup('earlier-token');
    complete.mockImplementation(() => {
      sessionStore.seed(null);
      setState.mockClear();
      return Promise.resolve(signedInBody());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'aborted' });

    expect(sessionStore.token()).toBeNull();
    expect(setState).not.toHaveBeenCalled();
    expect(establish).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(signedIn).not.toHaveBeenCalled();
    expect(loginFailed).not.toHaveBeenCalled();
  });

  it('reports a refused completion although a newer session overtook it', async () => {
    const h = setup();
    const { provider, complete, sessionStore, setState, signedIn, loginFailed, signOut } = h;
    complete.mockImplementation(() => {
      signedInElsewhere(h);
      setState.mockClear();
      return Promise.reject(stateExpired());
    });

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: 'expired' });

    expect(sessionStore.token()).toBe('newer-token');
    expect(setState).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(signedIn).not.toHaveBeenCalled();
    expect(loginFailed).toHaveBeenCalledTimes(1);
  });

  it('drops a completion whose page went while the answer arrived', async () => {
    const { provider, complete, setState, signedIn, loginFailed } = setup();
    const controller = new AbortController();
    complete.mockImplementation(() => {
      controller.abort();
      return Promise.resolve(pendingBody('late'));
    });

    await expect(provider.complete('google', PARAMS, controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
    expect(setState).not.toHaveBeenCalled();
    expect(signedIn).not.toHaveBeenCalled();
    expect(loginFailed).not.toHaveBeenCalled();
  });

  it('keeps a completion while only other parts of the store change', async () => {
    const { provider, complete, store, sessionState, sessionStore } = setup();
    const accessToken = buildToken();
    complete.mockImplementation(() => {
      store.setState({ loginLoading: true });
      sessionState.setState({ email: 'typed@example.com' });
      return Promise.resolve(signedInBody(accessToken));
    });

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(sessionStore.token()).toBe(accessToken);
  });

  it.each([
    ['settles', Promise.resolve(pendingBody('p-1'))],
    ['fails', null],
  ])('stops watching both stores once the completion %s', async (_label, answer) => {
    const { provider, complete, store, sessionStore } = setup();
    const stopPending = jest.fn();
    const stopSession = jest.fn();
    jest.spyOn(store, 'subscribe').mockReturnValue(stopPending);
    jest.spyOn(sessionStore, 'subscribe').mockReturnValue(stopSession);
    complete.mockImplementation(() => answer ?? Promise.reject(stateExpired()));

    await provider.complete('google', PARAMS, new AbortController().signal);

    expect(stopPending).toHaveBeenCalledTimes(1);
    expect(stopSession).toHaveBeenCalledTimes(1);
  });

  it('reports a refused completion with its reason code and returns its error kind', async () => {
    const { provider, complete, setState, loginFailed } = setup();
    const error = stateExpired();
    complete.mockRejectedValue(error);

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({
      kind: 'failed',
      error: 'expired',
    });
    expect(loginFailed).toHaveBeenCalledTimes(1);
    expect(loginFailed).toHaveBeenCalledWith({ kind: 'validation', status: 422 });
    expect(setState).not.toHaveBeenCalled();
  });

  it('reports an answer without a body as a generic failure', async () => {
    const { provider, complete, setState, loginFailed } = setup();
    complete.mockResolvedValue(undefined);

    await expect(
      provider.complete('google', PARAMS, new AbortController().signal)
    ).resolves.toEqual({ kind: 'failed', error: 'generic' });
    expect(loginFailed).toHaveBeenCalledWith({ kind: 'unknown', status: undefined });
    expect(setState).not.toHaveBeenCalled();
  });

  it('reports nothing when the caller aborted the completion', async () => {
    const { provider, complete, loginFailed } = setup();
    const controller = new AbortController();
    controller.abort();
    complete.mockRejectedValue(new Error('aborted'));

    await expect(provider.complete('google', PARAMS, controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
    expect(loginFailed).not.toHaveBeenCalled();
  });
});
