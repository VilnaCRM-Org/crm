import shellRegistrarSource from '@/config/shell-registrar-source';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import sessionSignOutHandler from '@/platform/features/session/utils/session-sign-out-handler';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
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
    sessionStore.provide(sessionRenewalAdapter);
    clearSpy = jest.spyOn(observabilityCore, 'clearUser').mockImplementation(() => {});
    jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockResolvedValue({ signOut: jest.fn().mockResolvedValue(undefined) });
  });

  afterEach(() => {
    sessionRenewalProvider.provide(null);
    jest.restoreAllMocks();
    resetClientStores();
  });

  it('clears the observability identity on sign-out', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });

    await sessionSignOutHandler.run();

    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('forgets a remembered sandbox demo session on sign-out', async () => {
    localStorage.setItem('vilnacrm.sandbox-demo-session', 'demo@vilnacrm.com');

    await sessionSignOutHandler.run();

    expect(localStorage.getItem('vilnacrm.sandbox-demo-session')).toBeNull();
  });

  it('exposes action wrappers that delegate to the resolved AuthStoreActions', async () => {
    await authActions.registerUser({ fullName: 'A', email: 'a@b.c', password: 'p' });
    authActions.resetRegistration();
    authActions.clearLoginError();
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

    await sessionSignOutHandler.run();

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.RestSignOutRepository);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith(token);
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
        const { default: adapter } = await import('@auth/data-providers/session-renewal-adapter');
        const { default: handler } =
          await import('@/platform/features/session/utils/session-sign-out-handler');
        const { default: session } = await import('@vilnacrm/crm-platform/session');
        session.provide(adapter);
        session.establish({ token: buildToken(), refreshToken: buildToken() });

        await expect(handler.run()).resolves.toBeUndefined();

        expect(capture).toHaveBeenCalledWith(failure, { source: 'session:sign-out' });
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
        const { default: adapter } = await import('@auth/data-providers/session-renewal-adapter');
        const { default: handler } =
          await import('@/platform/features/session/utils/session-sign-out-handler');
        const { default: session } = await import('@vilnacrm/crm-platform/session');
        const signOut = jest.fn().mockResolvedValue(undefined);
        jest.spyOn(stores.AuthProviderLoader.prototype, 'resolve').mockResolvedValue({ signOut });
        session.provide(adapter);
        session.establish({ token: buildToken(), refreshToken: buildToken() });

        await handler.run();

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

  it('reports an unloadable container and still clears the local session', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: buildToken() });
    const failure = new Error('chunk');
    jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockRejectedValue(failure);

    const capture = jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => {});

    await expect(sessionSignOutHandler.run()).resolves.toBeUndefined();

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'session:sign-out' });
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(sessionStore.token()).toBeNull();
    expect(sessionStore.refreshToken()).toBeNull();
  });
});
