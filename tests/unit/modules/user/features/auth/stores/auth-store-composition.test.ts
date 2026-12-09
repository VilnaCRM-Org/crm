import shellRegistrarSource from '@/config/shell-registrar-source';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import { AuthProviderLoader, useAuthStore, authActions } from '@auth/stores';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import containerProvider from '@vilnacrm/crm-platform/di/container';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore from '@vilnacrm/crm-platform/session';

describe('auth stores composition root', () => {
  let clearSpy: jest.SpyInstance;

  beforeAll(() => containerProvider.use('shell', shellRegistrarSource));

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

    expect(useAuthStore.getState()).toMatchObject({ user: null, loginError: null });
    expect(sessionStore.token()).toBeNull();
  });

  it('signs the session out on the server before it clears the local session', async () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: buildToken() });
    const heldTokens: Array<string | null> = [];
    const signOut = jest.fn(async () => {
      heldTokens.push(sessionStore.token());
    });
    const resolve = jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockResolvedValue({ signOut });

    await authActions.logout();

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(heldTokens).toEqual([token]);
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });

  it('reports a tokens chunk that fails to load and still clears the session', async () => {
    const failure = new Error('tokens chunk');

    try {
      await jest.isolateModulesAsync(async () => {
        jest.doMock('@/modules/user/config/tokens', () => {
          throw failure;
        });
        const { default: core } = await import('@vilnacrm/crm-platform/observability');
        const capture = jest.spyOn(core, 'captureError').mockImplementation(() => undefined);
        jest.spyOn(core, 'clearUser').mockImplementation(() => undefined);
        const stores = await import('@auth/stores');
        const { default: session } = await import('@vilnacrm/crm-platform/session');
        session.establish({ token: buildToken(), refreshToken: buildToken() });

        await expect(stores.authActions.logout()).resolves.toBeUndefined();

        expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:sign-out-session' });
        expect(session.token()).toBeNull();
        expect(session.refreshToken()).toBeNull();
      });
    } finally {
      jest.dontMock('@/modules/user/config/tokens');
    }
  });

  it('retries a tokens chunk that failed once and still signs out on the server', async () => {
    const chunkFailure = Object.assign(new Error('Loading chunk tokens failed.'), {
      name: 'ChunkLoadError',
    });
    let attempts = 0;

    try {
      await jest.isolateModulesAsync(async () => {
        jest.doMock('@/modules/user/config/tokens', () => {
          attempts += 1;
          if (attempts === 1) throw chunkFailure;
          return jest.requireActual('@/modules/user/config/tokens');
        });
        const { default: core } = await import('@vilnacrm/crm-platform/observability');
        const capture = jest.spyOn(core, 'captureError').mockImplementation(() => undefined);
        jest.spyOn(core, 'clearUser').mockImplementation(() => undefined);
        const stores = await import('@auth/stores');
        const { default: session } = await import('@vilnacrm/crm-platform/session');
        const signOut = jest.fn().mockResolvedValue(undefined);
        jest.spyOn(stores.AuthProviderLoader.prototype, 'resolve').mockResolvedValue({ signOut });
        session.establish({ token: buildToken(), refreshToken: buildToken() });

        await stores.authActions.logout();

        expect(attempts).toBe(2);
        expect(signOut).toHaveBeenCalledTimes(1);
        expect(capture).not.toHaveBeenCalled();
        expect(session.token()).toBeNull();
        expect(session.refreshToken()).toBeNull();
      });
    } finally {
      jest.dontMock('@/modules/user/config/tokens');
    }
  });

  it('still clears the local session when the container cannot be loaded', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });
    jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockRejectedValue(new Error('chunk'));

    const capture = jest.spyOn(observabilityCore, 'captureError');

    await expect(authActions.logout()).resolves.toBeUndefined();

    expect(capture).not.toHaveBeenCalled();
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });
});
