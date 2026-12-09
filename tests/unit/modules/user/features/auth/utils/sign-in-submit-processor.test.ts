import AUTH_TOKENS from '@/modules/user/config/tokens';
import sandboxDemoSessionProvider from '@/modules/user/lib/sandbox/sandbox-demo-session-provider';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import useSessionState from '@/platform/features/session/hooks/use-session-state';
import type { AuthProviderLoader } from '@auth/stores';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthError } from '@auth/types/auth-error';
import type { SignInSubmitContext } from '@auth/types/sign-in/sign-in-submit-context';
import type { SignInResult } from '@auth/types/two-factor/sign-in';
import signInSubmitProcessor from '@auth/utils/sign-in-submit-processor';
import {
  buildEmail,
  buildPassword,
  buildPendingSessionId,
  buildRecoveryCodeSet,
  buildToken,
} from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore from '@vilnacrm/crm-platform/session';
import sandboxDemoRestoreSource from '@vilnacrm/crm-platform/session/sandbox-demo-restore-source';
import type { PlatformSession, SessionState } from '@vilnacrm/crm-platform/session/types';

const DEMO = { email: 'demo@vilnacrm.com', password: 'Demo1234' };
const DEMO_TOKEN = 'sandbox-demo-session-token';

const invalid: AuthError = {
  kind: 'authentication',
  displayMessage: 'sign_in.errors.invalid_credentials',
  retryable: false,
  reason: 'invalid_credentials',
};

interface Stubs {
  readonly loader: AuthProviderLoader;
  readonly resolve: jest.Mock;
  readonly login: jest.Mock;
  readonly loginSettled: jest.Mock;
}

const stubs = (result: SignInResult | null = null): Stubs => {
  const login = jest.fn().mockResolvedValue(result);
  const loginSettled = jest.fn();
  const resolve = jest.fn((token: symbol) =>
    Promise.resolve(token === AUTH_TOKENS.GraphQLSignInProvider ? { login } : { loginSettled })
  );
  return { loader: { resolve } as unknown as AuthProviderLoader, resolve, login, loginSettled };
};

const dto = (): { email: string; password: string } => ({
  email: buildEmail(),
  password: buildPassword(),
});

const contextOf = (s: Stubs): SignInSubmitContext => ({
  loader: s.loader,
  store: useAuthStore,
  demoSession: sandboxDemoSessionProvider,
  session: authSessionProvider,
  sessionStore,
  signedOut: CLEARED_AUTH_STATE,
  twoFactorStatus: twoFactorStatusStore,
});

const held = (): SessionState => useSessionState.getState();

const holdEarlierSession = (): void => {
  sessionStore.establish({ token: buildToken(), refreshToken: buildToken(), email: buildEmail() });
};

const fakeSession = (): PlatformSession => ({
  token: () => null,
  refreshToken: () => null,
  subscribe: () => () => undefined,
  establish: jest.fn(),
  end: jest.fn(),
  seed: jest.fn(),
  provide: jest.fn(),
  rejected: jest.fn(),
});

const runWith = (
  s: Stubs,
  credentials = dto(),
  signal = new AbortController().signal
): Promise<boolean> => signInSubmitProcessor.run(contextOf(s), credentials, signal);

describe('SignInSubmitProcessor', () => {
  beforeEach(() => {
    resetClientStores();
    localStorage.removeItem('vilnacrm.sandbox-demo-session');
    useAuthStore.setState({ loginLoading: true });
  });

  afterEach(() => {
    localStorage.removeItem('vilnacrm.sandbox-demo-session');
    jest.restoreAllMocks();
  });

  it('resolves the sign-in provider once and calls login with the dto and signal', async () => {
    const s = stubs({ ok: false, error: invalid });
    const credentials = dto();
    const { signal } = new AbortController();

    await expect(runWith(s, credentials, signal)).resolves.toBe(true);

    expect(s.resolve).toHaveBeenNthCalledWith(1, AUTH_TOKENS.GraphQLSignInProvider);
    expect(s.login).toHaveBeenCalledTimes(1);
    expect(s.login).toHaveBeenCalledWith(credentials, signal);
  });

  it('writes the signed-out state plus the session with status disabled', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    const s = stubs({ ok: true, value: { kind: 'session', email, token, refreshToken } });
    const setState = jest.spyOn(useAuthStore, 'setState');
    const record = jest.spyOn(twoFactorStatusStore, 'record');
    const establish = jest.spyOn(sessionStore, 'establish');

    await runWith(s);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(setState).toHaveBeenLastCalledWith(CLEARED_AUTH_STATE);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith('disabled');
    expect(twoFactorStatusStore.status()).toBe('disabled');
    expect(establish).toHaveBeenCalledTimes(1);
    expect(establish).toHaveBeenCalledWith({ token, refreshToken, email });
    expect(held()).toEqual({ token, refreshToken, email });
    expect(setState.mock.invocationCallOrder.at(-1)).toBeLessThan(
      record.mock.invocationCallOrder[0] ?? 0
    );
    expect(record.mock.invocationCallOrder[0]).toBeLessThan(
      establish.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('ends an earlier session completely before recording a new session over it', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    holdEarlierSession();
    useAuthStore.setState({ recoveryCodesRemaining: buildRecoveryCodeSet().items.length });
    twoFactorStatusStore.record('enabled');
    const s = stubs({ ok: true, value: { kind: 'session', email, token, refreshToken } });
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    const setState = jest.spyOn(useAuthStore, 'setState');
    const end = jest.spyOn(sessionStore, 'end');
    const establish = jest.spyOn(sessionStore, 'establish');

    await runWith(s);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(useAuthStore.getState().recoveryCodesRemaining).toBeNull();
    expect(twoFactorStatusStore.status()).toBe('disabled');
    expect(held()).toEqual({ token, refreshToken, email });
    expect(clearUser).toHaveBeenCalledTimes(1);
    expect(demoForget).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith('signed-out');
    expect(setState).toHaveBeenCalledTimes(3);
    expect(setState).toHaveBeenNthCalledWith(1, CLEARED_AUTH_STATE);
    expect(setState).toHaveBeenNthCalledWith(2, CLEARED_AUTH_STATE);
    expect(setState).toHaveBeenLastCalledWith(CLEARED_AUTH_STATE);
    expect(establish).toHaveBeenCalledTimes(1);
    expect(establish).toHaveBeenCalledWith({ token, refreshToken, email });
    expect(end.mock.invocationCallOrder[0]).toBeLessThan(
      establish.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('records a new session without a logout when no token is held', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    useAuthStore.setState({ recoveryCodesRemaining: buildRecoveryCodeSet().items.length });
    const s = stubs({ ok: true, value: { kind: 'session', email, token, refreshToken } });
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    const setState = jest.spyOn(useAuthStore, 'setState');
    const end = jest.spyOn(sessionStore, 'end');
    const establish = jest.spyOn(sessionStore, 'establish');

    await runWith(s);

    expect(useAuthStore.getState().recoveryCodesRemaining).toBeNull();
    expect(clearUser).not.toHaveBeenCalled();
    expect(demoForget).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
    expect(setState).toHaveBeenCalledTimes(1);
    expect(establish).toHaveBeenCalledTimes(1);
    expect(establish).toHaveBeenCalledWith({ token, refreshToken, email });
  });

  it('ends a held sandbox demo session when a real session is issued', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    await runWith(stubs(), DEMO);
    expect(sandboxDemoRestoreSource.restore()).not.toBeNull();

    await runWith(stubs({ ok: true, value: { kind: 'session', email, token, refreshToken } }));

    expect(sandboxDemoRestoreSource.restore()).toBeNull();
    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(held()).toEqual({ token, refreshToken, email });
  });

  it('drops a pending session left by an earlier challenge when a session is issued', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });
    const s = stubs({ ok: true, value: { kind: 'session', email, token, refreshToken } });

    await runWith(s);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(useAuthStore.getState().pendingSessionId).toBeNull();
    expect(held()).toEqual({ token, refreshToken, email });
  });

  it('writes a challenge patch with the pending session and never a token', async () => {
    const email = buildEmail();
    const pendingSessionId = buildPendingSessionId();
    const s = stubs({ ok: true, value: { kind: 'challenge', email, pendingSessionId } });
    const establish = jest.spyOn(sessionStore, 'establish');

    await runWith(s);

    const state = useAuthStore.getState();
    expect(state).toEqual({ ...CLEARED_AUTH_STATE, pendingSessionId });
    expect(sessionStore.token()).toBeNull();
    expect(establish).not.toHaveBeenCalled();
    expect(twoFactorStatusStore.status()).toBe('unknown');
  });

  it('ends an earlier session completely when a challenge follows a held token', async () => {
    const email = buildEmail();
    const pendingSessionId = buildPendingSessionId();
    holdEarlierSession();
    useAuthStore.setState({ recoveryCodesRemaining: buildRecoveryCodeSet().items.length });
    twoFactorStatusStore.record('enabled');
    const s = stubs({ ok: true, value: { kind: 'challenge', email, pendingSessionId } });
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    const setState = jest.spyOn(useAuthStore, 'setState');
    const establish = jest.spyOn(sessionStore, 'establish');

    await runWith(s);

    expect(useAuthStore.getState()).toEqual({ ...CLEARED_AUTH_STATE, pendingSessionId });
    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(useAuthStore.getState().recoveryCodesRemaining).toBeNull();
    expect(held()).toEqual({ token: null, refreshToken: null, email: '' });
    expect(establish).not.toHaveBeenCalled();
    expect(clearUser).toHaveBeenCalledTimes(1);
    expect(demoForget).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenLastCalledWith({ ...CLEARED_AUTH_STATE, pendingSessionId });
  });

  it('ends a held sandbox demo session when a challenge is issued', async () => {
    const s = stubs({
      ok: true,
      value: { kind: 'challenge', email: buildEmail(), pendingSessionId: buildPendingSessionId() },
    });
    await runWith(stubs(), DEMO);
    expect(sandboxDemoRestoreSource.restore()).not.toBeNull();

    await runWith(s);

    expect(sandboxDemoRestoreSource.restore()).toBeNull();
    expect(sessionStore.token()).toBeNull();
  });

  it('clears stale fields from the patch without a logout when no token is held', async () => {
    const email = buildEmail();
    const pendingSessionId = buildPendingSessionId();
    useAuthStore.setState({ recoveryCodesRemaining: buildRecoveryCodeSet().items.length });
    const s = stubs({ ok: true, value: { kind: 'challenge', email, pendingSessionId } });
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    const setState = jest.spyOn(useAuthStore, 'setState');
    const record = jest.spyOn(twoFactorStatusStore, 'record');

    await runWith(s);

    expect(useAuthStore.getState()).toEqual({ ...CLEARED_AUTH_STATE, pendingSessionId });
    expect(clearUser).not.toHaveBeenCalled();
    expect(demoForget).not.toHaveBeenCalled();
    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith({ ...CLEARED_AUTH_STATE, pendingSessionId });
    expect(record).not.toHaveBeenCalled();
  });

  it('keeps a held session and logs nobody out for a failed sign-in', async () => {
    const token = buildToken();
    const recoveryCodesRemaining = buildRecoveryCodeSet().items.length;
    sessionStore.establish({ token, refreshToken: null });
    useAuthStore.setState({ recoveryCodesRemaining });
    twoFactorStatusStore.record('enabled');
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const demoForget = jest.spyOn(sandboxDemoRestoreSource, 'forget');

    await runWith(stubs({ ok: false, error: invalid }));

    expect(useAuthStore.getState()).toMatchObject({ recoveryCodesRemaining });
    expect(twoFactorStatusStore.status()).toBe('enabled');
    expect(sessionStore.token()).toBe(token);
    expect(clearUser).not.toHaveBeenCalled();
    expect(demoForget).not.toHaveBeenCalled();
  });

  it('keeps a held session when a session resolves after the abort', async () => {
    const token = buildToken();
    const recoveryCodesRemaining = buildRecoveryCodeSet().items.length;
    sessionStore.establish({ token, refreshToken: null });
    useAuthStore.setState({ recoveryCodesRemaining });
    const s = stubs();
    const controller = new AbortController();
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    s.login.mockImplementation(async () => {
      controller.abort();
      return {
        ok: true,
        value: { kind: 'session', email: buildEmail(), token: buildToken(), refreshToken: null },
      };
    });

    await runWith(s, dto(), controller.signal);

    expect(useAuthStore.getState()).toMatchObject({ recoveryCodesRemaining });
    expect(sessionStore.token()).toBe(token);
    expect(clearUser).not.toHaveBeenCalled();
    expect(s.resolve).toHaveBeenCalledTimes(1);
    expect(s.loginSettled).not.toHaveBeenCalled();
  });

  it('writes the failure as loginError and stops loading', async () => {
    const s = stubs({ ok: false, error: invalid });

    await runWith(s);

    expect(useAuthStore.getState()).toMatchObject({ loginLoading: false, loginError: invalid });
  });

  it('writes loading false only, and records nothing, for an aborted result', async () => {
    const aborted: AuthError = {
      kind: 'network',
      displayMessage: '',
      retryable: false,
      aborted: true,
    };
    const s = stubs({ ok: false, error: aborted });
    const kept = buildEmail();
    sessionStore.establish({ token: buildToken(), refreshToken: null, email: kept });

    await runWith(s);

    expect(useAuthStore.getState()).toMatchObject({ loginLoading: false, loginError: null });
    expect(held().email).toBe(kept);
    expect(s.resolve).toHaveBeenCalledTimes(1);
    expect(s.loginSettled).not.toHaveBeenCalled();
  });

  it('records nothing when the sign-in is aborted while the signals load', async () => {
    const s = stubs({ ok: false, error: invalid });
    const controller = new AbortController();
    const loginSettled = jest.fn();
    s.resolve.mockImplementation((token: symbol) => {
      if (token === AUTH_TOKENS.GraphQLSignInProvider) return Promise.resolve({ login: s.login });
      controller.abort();
      return Promise.resolve({ loginSettled });
    });

    await runWith(s, dto(), controller.signal);

    expect(s.resolve).toHaveBeenNthCalledWith(2, AUTH_TOKENS.AuthSecuritySignals);
    expect(loginSettled).not.toHaveBeenCalled();
  });

  it('hands the settled result to the security signals once, unless aborted', async () => {
    const result: SignInResult = { ok: false, error: invalid };
    const s = stubs(result);

    await runWith(s);

    expect(s.resolve).toHaveBeenNthCalledWith(2, AUTH_TOKENS.AuthSecuritySignals);
    expect(s.loginSettled).toHaveBeenCalledTimes(1);
    expect(s.loginSettled).toHaveBeenCalledWith(result);
  });

  it('writes loading false only and skips the signals for a failure after the abort', async () => {
    const s = stubs({ ok: false, error: invalid });
    const controller = new AbortController();
    s.login.mockImplementation(async () => {
      controller.abort();
      return { ok: false, error: invalid };
    });
    const setState = jest.spyOn(useAuthStore, 'setState');

    await expect(runWith(s, dto(), controller.signal)).resolves.toBe(true);

    expect(setState).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith({ loginLoading: false });
    expect(useAuthStore.getState()).toMatchObject({ loginLoading: false, loginError: null });
    expect(s.loginSettled).not.toHaveBeenCalled();
  });

  it('does not apply a session that resolves after the abort', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    const s = stubs();
    const controller = new AbortController();
    s.login.mockImplementation(async () => {
      controller.abort();
      return { ok: true, value: { kind: 'session', email, token, refreshToken } };
    });

    await expect(runWith(s, dto(), controller.signal)).resolves.toBe(true);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
    expect(s.resolve).toHaveBeenCalledTimes(1);
    expect(s.loginSettled).not.toHaveBeenCalled();
  });

  it('does not apply a challenge that resolves after the abort', async () => {
    const email = buildEmail();
    const pendingSessionId = buildPendingSessionId();
    const s = stubs();
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const controller = new AbortController();
    s.login.mockImplementation(async () => {
      controller.abort();
      return { ok: true, value: { kind: 'challenge', email, pendingSessionId } };
    });

    await runWith(s, dto(), controller.signal);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(clearUser).not.toHaveBeenCalled();
  });

  it('keeps a held session when a challenge resolves after the abort', async () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: null });
    const s = stubs();
    const controller = new AbortController();
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    s.login.mockImplementation(async () => {
      controller.abort();
      return {
        ok: true,
        value: {
          kind: 'challenge',
          email: buildEmail(),
          pendingSessionId: buildPendingSessionId(),
        },
      };
    });

    await runWith(s, dto(), controller.signal);

    expect(useAuthStore.getState()).toMatchObject({ pendingSessionId: null });
    expect(sessionStore.token()).toBe(token);
    expect(clearUser).not.toHaveBeenCalled();
  });

  it('survives a failing signals step without disturbing the written state', async () => {
    const s = stubs({ ok: false, error: invalid });
    s.resolve.mockImplementation((token: symbol) =>
      token === AUTH_TOKENS.GraphQLSignInProvider
        ? Promise.resolve({ login: s.login })
        : Promise.reject(new Error('no signals'))
    );

    await expect(runWith(s)).resolves.toBe(true);

    expect(useAuthStore.getState().loginError).toEqual(invalid);
  });

  it('reports an unresolved provider without writing state or sending a request', async () => {
    const s = stubs();
    s.resolve.mockRejectedValue(new Error('chunk'));
    const setState = jest.spyOn(useAuthStore, 'setState');

    await expect(runWith(s)).resolves.toBe(false);

    expect(s.resolve).toHaveBeenCalledTimes(1);
    expect(s.login).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
  });

  describe('sandbox demo credentials', () => {
    it('signs in without resolving the provider or sending a request', async () => {
      const s = stubs();
      const establish = jest.spyOn(sessionStore, 'establish');

      await expect(runWith(s, DEMO)).resolves.toBe(true);

      expect(s.resolve).toHaveBeenCalledTimes(1);
      expect(s.resolve).toHaveBeenCalledWith(AUTH_TOKENS.AuthSecuritySignals);
      expect(s.resolve).not.toHaveBeenCalledWith(AUTH_TOKENS.GraphQLSignInProvider);
      expect(s.login).not.toHaveBeenCalled();
      expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
      expect(twoFactorStatusStore.status()).toBe('disabled');
      expect(establish).toHaveBeenCalledTimes(1);
      expect(establish).toHaveBeenCalledWith({
        token: DEMO_TOKEN,
        refreshToken: null,
        email: DEMO.email,
      });
      expect(held()).toEqual({ token: DEMO_TOKEN, refreshToken: null, email: DEMO.email });
      sandboxDemoRestoreSource.forget();
    });

    it('ends an earlier real session before recording the demo session', async () => {
      holdEarlierSession();
      useAuthStore.setState({ recoveryCodesRemaining: buildRecoveryCodeSet().items.length });
      twoFactorStatusStore.record('enabled');
      const clearUser = jest.spyOn(observabilityCore, 'clearUser');
      const establish = jest.spyOn(sessionStore, 'establish');

      await runWith(stubs(), DEMO);

      expect(clearUser).toHaveBeenCalledTimes(1);
      expect(sandboxDemoRestoreSource.restore()).toBe(DEMO_TOKEN);
      expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
      expect(twoFactorStatusStore.status()).toBe('disabled');
      expect(establish).toHaveBeenCalledTimes(1);
      expect(held()).toEqual({ token: DEMO_TOKEN, refreshToken: null, email: DEMO.email });
      sandboxDemoRestoreSource.forget();
    });

    it('keeps the demo session remembered when the demo signs in over itself', async () => {
      await runWith(stubs(), DEMO);
      const clearUser = jest.spyOn(observabilityCore, 'clearUser');

      await runWith(stubs(), DEMO);

      expect(clearUser).toHaveBeenCalledTimes(1);
      expect(sandboxDemoRestoreSource.restore()).toBe(DEMO_TOKEN);
      expect(sessionStore.token()).toBe(DEMO_TOKEN);
      sandboxDemoRestoreSource.forget();
    });

    it('records the demo session as a settled successful sign-in', async () => {
      const s = stubs();

      await runWith(s, DEMO);

      expect(s.loginSettled).toHaveBeenCalledTimes(1);
      expect(s.loginSettled).toHaveBeenCalledWith({
        ok: true,
        value: { kind: 'session', email: DEMO.email, token: DEMO_TOKEN, refreshToken: null },
      });
      sandboxDemoRestoreSource.forget();
    });

    it('keeps the demo session when the signals fail to load', async () => {
      const s = stubs();
      s.resolve.mockRejectedValue(new Error('chunk'));

      await expect(runWith(s, DEMO)).resolves.toBe(true);

      expect(s.loginSettled).not.toHaveBeenCalled();
      expect(useAuthStore.getState()).toMatchObject({ loginLoading: false });
      expect(sessionStore.token()).toBe(DEMO_TOKEN);
      sandboxDemoRestoreSource.forget();
    });

    it('does not use the demo session for an aborted signal', async () => {
      const s = stubs({ ok: false, error: invalid });
      const controller = new AbortController();
      controller.abort();

      await runWith(s, DEMO, controller.signal);

      expect(s.login).toHaveBeenCalledTimes(1);
      expect(sessionStore.token()).toBeNull();
    });

    it('sends other credentials to the provider', async () => {
      const s = stubs({ ok: false, error: invalid });

      await runWith(s, { email: DEMO.email, password: buildPassword() });

      expect(s.login).toHaveBeenCalledTimes(1);
    });
  });
});

describe('SignInSubmitProcessor settled patch loaded inside the test', () => {
  const runLoaded = async (
    result: SignInResult,
    aborting = false
  ): Promise<{
    readonly patches: unknown[][];
    readonly grants: unknown[][];
    readonly records: unknown[][];
    readonly handled: boolean;
  }> => {
    const { processor, tokens } = await loadIsolated(async () => ({
      processor: (await import('@auth/utils/sign-in-submit-processor')).default,
      tokens: (await import('@/modules/user/config/tokens')).default,
    }));
    const controller = new AbortController();
    const login = jest.fn(async () => {
      if (aborting) controller.abort();
      return result;
    });
    const resolve = jest.fn((token: symbol) =>
      Promise.resolve(
        token === tokens.GraphQLSignInProvider ? { login } : { loginSettled: jest.fn() }
      )
    );
    const setState = jest.fn();
    const record = jest.fn();
    const session = fakeSession();
    const handled = await processor.run(
      {
        loader: { resolve } as unknown as AuthProviderLoader,
        store: { setState },
        demoSession: sandboxDemoSessionProvider,
        session: { token: () => null, signOut: jest.fn() },
        sessionStore: session,
        signedOut: CLEARED_AUTH_STATE,
        twoFactorStatus: { record },
      },
      dto(),
      controller.signal
    );
    return {
      patches: setState.mock.calls,
      grants: jest.mocked(session.establish).mock.calls,
      records: record.mock.calls,
      handled,
    };
  };

  it('writes the signed-out state plus the session with loading cleared', async () => {
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();

    const { patches, grants, records, handled } = await runLoaded({
      ok: true,
      value: { kind: 'session', email, token, refreshToken },
    });

    expect(handled).toBe(true);
    expect(patches).toStrictEqual([[CLEARED_AUTH_STATE]]);
    expect(records).toStrictEqual([['disabled']]);
    expect(grants).toStrictEqual([[{ token, refreshToken, email }]]);
  });

  it('logs a held session out before writing the new session', async () => {
    const { processor, tokens } = await loadIsolated(async () => ({
      processor: (await import('@auth/utils/sign-in-submit-processor')).default,
      tokens: (await import('@/modules/user/config/tokens')).default,
    }));
    const email = buildEmail();
    const token = buildToken();
    const refreshToken = buildToken();
    const signOut = jest.fn();
    const setState = jest.fn();
    const record = jest.fn();
    const session = fakeSession();
    const login = jest.fn(async () => ({
      ok: true,
      value: { kind: 'session', email, token, refreshToken },
    }));
    const resolve = jest.fn((key: symbol) =>
      Promise.resolve(
        key === tokens.GraphQLSignInProvider ? { login } : { loginSettled: jest.fn() }
      )
    );

    await processor.run(
      {
        loader: { resolve } as unknown as AuthProviderLoader,
        store: { setState },
        demoSession: sandboxDemoSessionProvider,
        session: { token: () => buildToken(), signOut },
        sessionStore: session,
        signedOut: CLEARED_AUTH_STATE,
        twoFactorStatus: { record },
      },
      dto(),
      new AbortController().signal
    );

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(setState.mock.calls).toStrictEqual([[CLEARED_AUTH_STATE]]);
    expect(record.mock.calls).toStrictEqual([['disabled']]);
    expect(session.establish).toHaveBeenCalledTimes(1);
    expect(session.establish).toHaveBeenCalledWith({ token, refreshToken, email });
    expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(
      setState.mock.invocationCallOrder[0] ?? 0
    );
  });

  it('writes the failure with loading cleared', async () => {
    const { patches, grants } = await runLoaded({ ok: false, error: invalid });

    expect(patches).toStrictEqual([[{ loginLoading: false, loginError: invalid }]]);
    expect(grants).toStrictEqual([]);
  });

  it('writes only the cleared loading flag for an aborted failure', async () => {
    const aborted: AuthError = {
      kind: 'network',
      displayMessage: '',
      retryable: false,
      aborted: true,
    };

    const { patches } = await runLoaded({ ok: false, error: aborted });

    expect(patches).toStrictEqual([[{ loginLoading: false }]]);
  });

  it('writes only the cleared loading flag when the signal aborts during the request', async () => {
    const { patches } = await runLoaded({ ok: false, error: invalid }, true);

    expect(patches).toStrictEqual([[{ loginLoading: false }]]);
  });

  it('writes the signed-out state with the pending session for a challenge', async () => {
    const email = buildEmail();
    const pendingSessionId = buildPendingSessionId();

    const { patches, grants } = await runLoaded({
      ok: true,
      value: { kind: 'challenge', email, pendingSessionId },
    });

    expect(patches).toStrictEqual([[{ ...CLEARED_AUTH_STATE, pendingSessionId }]]);
    expect(grants).toStrictEqual([]);
  });
});
