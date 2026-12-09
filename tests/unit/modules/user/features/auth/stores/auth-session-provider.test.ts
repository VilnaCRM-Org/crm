import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore from '@vilnacrm/crm-platform/session';
import sandboxDemoRestoreSource from '@vilnacrm/crm-platform/session/sandbox-demo-restore-source';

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

  it('signs out unconditionally through the platform session, forgetting a demo login', () => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });
    useAuthStore.setState({ loginLoading: true });
    twoFactorStatusStore.record('enabled');
    const clearUser = jest.spyOn(observabilityCore, 'clearUser');
    const forget = jest.spyOn(sandboxDemoRestoreSource, 'forget');
    const end = jest.spyOn(sessionStore, 'end');

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
    expect(end).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledWith('signed-out');
    expect(clearUser).toHaveBeenCalledTimes(1);
    expect(clearUser.mock.contexts[0]).toBe(observabilityCore);
    expect(forget).toHaveBeenCalledTimes(1);
    expect(forget.mock.contexts[0]).toBe(sandboxDemoRestoreSource);
    expect(end.mock.invocationCallOrder[0]).toBeLessThan(forget.mock.invocationCallOrder[0] ?? 0);
  });
});
