import sandboxDemoSessionProvider from '@/config/env/sandbox-demo-session-provider';
import observabilityCore from '@/services/observability/observability-core';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';

describe('authSessionProvider', () => {
  afterEach(() => {
    resetClientStores();
    jest.restoreAllMocks();
  });

  it('reads the token the auth store holds now', () => {
    const token = buildToken();
    useAuthStore.setState({ token });

    expect(authSessionProvider.token()).toBe(token);

    useAuthStore.setState({ token: null });

    expect(authSessionProvider.token()).toBeNull();
  });

  it('signs out unconditionally, the teardown logout shares with a refused session', () => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const signOut = jest.spyOn(sandboxDemoSessionProvider, 'signOut');

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(clearUser).toHaveBeenCalledTimes(1);
    expect(clearUser.mock.contexts[0]).toBe(observabilityCore);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut.mock.contexts[0]).toBe(sandboxDemoSessionProvider);
  });
});
