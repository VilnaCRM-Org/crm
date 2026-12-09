import '../../../../../setup';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import sessionStore from '@vilnacrm/crm-platform/session';

describe('authSessionProvider over the platform session (integration)', () => {
  afterEach(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
    sessionStore.seed(null);
  });

  it('reads the held token and signs the session out', () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: buildToken() });
    useAuthStore.setState({ twoFactorStatus: 'enabled' });
    expect(authSessionProvider.token()).toBe(token);

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });
});
