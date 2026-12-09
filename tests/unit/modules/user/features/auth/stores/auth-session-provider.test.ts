import sandboxDemoSessionProvider from '@/config/env/sandbox-demo-session-provider';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore from '@vilnacrm/crm-platform/session';

describe('authSessionProvider', () => {
  afterEach(() => {
    resetClientStores();
    jest.restoreAllMocks();
  });

  it('reads the token the platform session holds now', () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: null });

    expect(authSessionProvider.token()).toBe(token);

    sessionStore.seed(null);

    expect(authSessionProvider.token()).toBeNull();
  });

  it('signs out unconditionally, the teardown logout shares with a refused session', () => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });
    useAuthStore.setState({ twoFactorStatus: 'enabled', loginLoading: true });
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const signOut = jest.spyOn(sandboxDemoSessionProvider, 'signOut');
    const end = jest.spyOn(sessionStore, 'end');

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith('signed-out');
    expect(clearUser).toHaveBeenCalledTimes(1);
    expect(clearUser.mock.contexts[0]).toBe(observabilityCore);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut.mock.contexts[0]).toBe(sandboxDemoSessionProvider);
    expect(signOut.mock.invocationCallOrder[0]).toBeLessThan(end.mock.invocationCallOrder[0] ?? 0);
  });
});
