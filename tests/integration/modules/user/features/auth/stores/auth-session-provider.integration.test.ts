import '../../../../../setup';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import sessionStore from '@vilnacrm/platform-module/session';

describe('authSessionProvider over the platform session (integration)', () => {
  afterEach(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
    twoFactorStatusStore.record('unknown');
  });

  it('reads the held token and signs the session out', () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: buildToken() });
    useAuthStore.setState({ recoveryCodesRemaining: 1 });
    twoFactorStatusStore.record('enabled');
    expect(authSessionProvider.token()).toBe(token);

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });
});
