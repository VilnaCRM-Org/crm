import '../../../../../setup';
import '@tests/utils/shell-container';

import { act, renderHook } from '@testing-library/react';

import * as authStores from '@auth/stores';
import { useAuthStore, authActions, useAuthState } from '@auth/stores';
import { buildToken, buildUser } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import sessionStore from '@vilnacrm/crm-platform/session';

import server from '../../../../../mocks/server';

describe('auth stores composition root integration', () => {
  afterEach(() => {
    server.resetHandlers();
    act(() => {
      resetClientStores();
    });
  });

  it('drives registration through the real repository and clears state', async () => {
    await authActions.registerUser(buildUser());
    expect(useAuthStore.getState().registerError).toBeNull();

    authActions.resetRegistration();
    authActions.clearLoginError();
    await authActions.logout();
    authActions.reset();

    expect(sessionStore.token()).toBeNull();
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      loginError: null,
      registerError: null,
    });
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

  it('exposes the reactive auth-state hook through the composition root', () => {
    const { result } = renderHook(() => useAuthState());
    expect(result.current.twoFactorStatus).toBe('unknown');
  });

  it('exposes no token slice hook: the session token belongs to the platform session', () => {
    expect(Object.keys(authStores)).not.toContain('useAuthToken');
  });
});
