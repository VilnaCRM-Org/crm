import '../../../../../setup';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';

describe('authSessionProvider over the auth store (integration)', () => {
  afterEach(() => {
    useAuthStore.setState(CLEARED_AUTH_STATE);
  });

  it('reads the held token and signs the session out', () => {
    const token = buildToken();
    useAuthStore.setState({ token });
    expect(authSessionProvider.token()).toBe(token);

    authSessionProvider.signOut();

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
  });
});
