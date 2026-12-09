import { act, renderHook } from '@testing-library/react';

import useAuthState from '@auth/stores/use-auth-state';
import type useAuthStoreHook from '@auth/stores/use-auth-store';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import type { AuthState } from '@auth/types/auth-store';
import { buildEmail, buildFullName, buildPendingSessionId, buildToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import { PRELOADED_AUTH_TOKEN_WINDOW_KEY } from '@tests/utils/seed-preloaded-auth-token';

const ENV_KEY = 'REACT_APP_LHCI_PRELOADED_AUTH_TOKEN';
const OPT_IN_KEY = 'ENABLE_PRELOADED_AUTH_TOKEN_SEED';
const DEMO_STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const DEMO_EMAIL = 'demo@vilnacrm.com';

const CLEARED: AuthState = {
  user: null,
  loginLoading: false,
  loginError: null,
  registerLoading: false,
  registerError: null,
  twoFactorStatus: 'unknown',
  pendingSessionId: null,
  recoveryCodesRemaining: null,
};

type AuthStoreModule = {
  default: typeof useAuthStoreHook;
  CLEARED_AUTH_STATE: AuthState;
};

const loadFresh = (): Promise<AuthStoreModule> =>
  loadIsolated(() => import('@auth/stores/use-auth-store'));

describe('useAuthStore', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    resetClientStores();
    process.env = { ...originalEnv };
    delete process.env[ENV_KEY];
    delete process.env[OPT_IN_KEY];
    delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
  });

  afterEach(() => {
    Object.defineProperty(process, 'env', { configurable: true, value: originalEnv });
    delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
    localStorage.removeItem(DEMO_STORAGE_KEY);
  });

  it('exports the cleared state as the baseline every field falls back to', () => {
    expect(CLEARED_AUTH_STATE).toEqual(CLEARED);
  });

  it('starts from the fully cleared state', async () => {
    const fresh = await loadFresh();

    expect(fresh.default.getState()).toEqual(CLEARED);
  });

  it('holds no session slice: token, refresh token and e-mail live in the platform session', () => {
    expect(Object.keys(useAuthStore.getState())).not.toContain('token');
    expect(Object.keys(useAuthStore.getState())).not.toContain('refreshToken');
    expect(Object.keys(useAuthStore.getState())).not.toContain('email');
  });

  it('merges partial writes and returns to the cleared state when it is written back', () => {
    const email = buildEmail();
    useAuthStore.setState({
      user: { email, fullName: buildFullName() },
      loginLoading: true,
      loginError: { kind: 'server', displayMessage: 'Down', retryable: true },
      registerLoading: true,
      registerError: { kind: 'conflict', displayMessage: 'Taken', retryable: false },
    });
    expect(useAuthStore.getState()).toMatchObject({
      user: { email },
      loginLoading: true,
      registerLoading: true,
    });

    useAuthStore.setState(CLEARED_AUTH_STATE);

    expect(useAuthStore.getState()).toEqual(CLEARED);
  });

  it('re-renders a useAuthState consumer when the store changes', () => {
    const { result } = renderHook(() => useAuthState());
    expect(result.current.loginLoading).toBe(false);

    act(() => useAuthStore.setState({ loginLoading: true }));

    expect(result.current.loginLoading).toBe(true);
  });

  it('does not restore a remembered sandbox demo session when the module loads', async () => {
    localStorage.setItem(DEMO_STORAGE_KEY, DEMO_EMAIL);

    const fresh = await loadFresh();

    expect(fresh.default.getState()).toEqual(CLEARED);
  });

  it('does not read the preloaded window seed when the module loads', async () => {
    window[PRELOADED_AUTH_TOKEN_WINDOW_KEY] = ` ${buildToken()} `;

    const fresh = await loadFresh();

    expect(fresh.default.getState()).toEqual(CLEARED);
  });

  it('does not read the env seed even in a production build that opted in', async () => {
    process.env.NODE_ENV = 'production';
    process.env[OPT_IN_KEY] = 'true';
    process.env[ENV_KEY] = buildToken();

    const fresh = await loadFresh();

    expect(fresh.default.getState()).toEqual(CLEARED);
  });

  describe('two-factor status', () => {
    it('starts as unknown, with or without a preset seed', async () => {
      expect((await loadFresh()).default.getState().twoFactorStatus).toBe('unknown');

      window[PRELOADED_AUTH_TOKEN_WINDOW_KEY] = buildToken();
      const seeded = (await loadFresh()).default.getState();

      expect(seeded.twoFactorStatus).toBe('unknown');
    });

    it('returns to unknown when the cleared state is written back', () => {
      useAuthStore.setState({ twoFactorStatus: 'enabled' });

      useAuthStore.setState(CLEARED_AUTH_STATE);

      expect(useAuthStore.getState()).toEqual(CLEARED);
    });

    it('returns to unknown through the reset helper', () => {
      useAuthStore.setState({ twoFactorStatus: 'disabled' });

      resetClientStores();

      expect(useAuthStore.getState().twoFactorStatus).toBe('unknown');
    });

    it('merges a status patch without touching the other fields', () => {
      const user = { email: buildEmail() };
      useAuthStore.setState({ user });

      useAuthStore.setState({ twoFactorStatus: 'enabled' });

      expect(useAuthStore.getState()).toEqual({ ...CLEARED, user, twoFactorStatus: 'enabled' });
    });
  });

  it('starts without a pending session and clears one with the rest of the state', async () => {
    expect((await loadFresh()).default.getState().pendingSessionId).toBeNull();

    useAuthStore.setState({ pendingSessionId: buildPendingSessionId(), loginLoading: true });
    useAuthStore.setState(CLEARED_AUTH_STATE);

    expect(useAuthStore.getState().pendingSessionId).toBeNull();
  });

  it('starts with no recovery-code count and clears one with the rest of the state', async () => {
    expect((await loadFresh()).default.getState().recoveryCodesRemaining).toBeNull();

    useAuthStore.setState({ recoveryCodesRemaining: 1, loginLoading: true });
    expect(useAuthStore.getState().recoveryCodesRemaining).toBe(1);
    useAuthStore.setState(CLEARED_AUTH_STATE);

    expect(useAuthStore.getState().recoveryCodesRemaining).toBeNull();
  });

  it('holds data only: no action, no function member, no persisted copy', () => {
    const members = Object.values(useAuthStore.getState());

    expect(members.filter((member) => typeof member === 'function')).toEqual([]);
    expect(Object.keys(useAuthStore.getState()).sort()).toEqual(Object.keys(CLEARED).sort());
    expect(Reflect.has(useAuthStore, 'persist')).toBe(false);
  });

  it('restores the initial state through the reset helper', () => {
    useAuthStore.setState({ user: { email: buildEmail() }, loginLoading: true });

    resetClientStores();

    expect(useAuthStore.getState()).toEqual(CLEARED);
  });
});
