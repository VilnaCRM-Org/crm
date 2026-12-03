import AUTH_TOKENS from '@/modules/user/config/tokens';
import observabilityCore from '@/services/observability/observability-core';
import { AuthProviderLoader, useAuthStore, authActions } from '@auth/stores';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';

describe('auth stores composition root', () => {
  let clearSpy: jest.SpyInstance;

  beforeEach(() => {
    clearSpy = jest.spyOn(observabilityCore, 'clearUser').mockImplementation(() => {});
    jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockResolvedValue({ signOut: jest.fn().mockResolvedValue(undefined) });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    resetClientStores();
  });

  it('clears the observability identity on logout', async () => {
    await authActions.logout();

    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('forgets a remembered sandbox demo session on logout', async () => {
    localStorage.setItem('vilnacrm.sandbox-demo-session', 'demo@vilnacrm.com');

    await authActions.logout();

    expect(localStorage.getItem('vilnacrm.sandbox-demo-session')).toBeNull();
  });

  it('exposes action wrappers that delegate to the resolved AuthStoreActions', async () => {
    await authActions.registerUser({ fullName: 'A', email: 'a@b.c', password: 'p' });
    authActions.resetRegistration();
    authActions.clearLoginError();
    await authActions.logout();
    authActions.reset();

    expect(useAuthStore.getState()).toMatchObject({ token: null, user: null, loginError: null });
  });

  it('signs the session out on the server before it clears the local session', async () => {
    const token = buildToken();
    useAuthStore.setState({ token, refreshToken: buildToken() });
    const heldTokens: Array<string | null> = [];
    const signOut = jest.fn(async () => {
      heldTokens.push(useAuthStore.getState().token);
    });
    const resolve = jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockResolvedValue({ signOut });

    await authActions.logout();

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(heldTokens).toEqual([token]);
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });

  it('still clears the local session when the container cannot be loaded', async () => {
    useAuthStore.setState({ token: buildToken(), refreshToken: buildToken() });
    jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockRejectedValue(new Error('chunk'));

    await expect(authActions.logout()).resolves.toBeUndefined();

    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState()).toMatchObject({ token: null, refreshToken: null });
  });
});
