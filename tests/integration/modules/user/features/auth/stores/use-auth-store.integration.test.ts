import '../../../../../setup';

import { act, renderHook } from '@testing-library/react';

import useAuthState from '@auth/stores/use-auth-state';
import type useAuthStoreHook from '@auth/stores/use-auth-store';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import { buildToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import { PRELOADED_AUTH_TOKEN_WINDOW_KEY } from '@tests/utils/seed-preloaded-auth-token';

const ENV_KEY = 'REACT_APP_LHCI_PRELOADED_AUTH_TOKEN';
const OPT_IN_KEY = 'ENABLE_PRELOADED_AUTH_TOKEN_SEED';

const loadFresh = (): Promise<typeof useAuthStoreHook> =>
  loadIsolated(async () => (await import('@auth/stores/use-auth-store')).default);

describe('useAuthStore integration coverage', () => {
  beforeEach(() => resetClientStores());

  it('merges updates, exposes a cleared baseline, and resets', () => {
    useAuthStore.setState({ twoFactorStatus: 'enabled', recoveryCodesRemaining: 3 });
    expect(useAuthStore.getState()).toMatchObject({
      twoFactorStatus: 'enabled',
      recoveryCodesRemaining: 3,
    });

    useAuthStore.setState(CLEARED_AUTH_STATE);

    expect(useAuthStore.getState()).toEqual(CLEARED_AUTH_STATE);
  });

  it('re-renders consumers of useAuthState on change', () => {
    const { result } = renderHook(() => useAuthState());
    expect(result.current.twoFactorStatus).toBe('unknown');

    act(() => useAuthStore.setState({ twoFactorStatus: 'disabled' }));

    expect(result.current.twoFactorStatus).toBe('disabled');
  });
});

describe('useAuthStore ignores the preloaded auth token seed (integration)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env[ENV_KEY];
    delete process.env[OPT_IN_KEY];
    delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
  });

  afterEach(() => {
    Object.defineProperty(process, 'env', { configurable: true, value: originalEnv });
    delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
  });

  it('starts the loaded store cleared with a window token preset', async () => {
    window[PRELOADED_AUTH_TOKEN_WINDOW_KEY] = ` ${buildToken()} `;

    expect((await loadFresh()).getState()).toEqual(CLEARED_AUTH_STATE);
  });

  it('starts a production build cleared when both sources are preset', async () => {
    process.env.NODE_ENV = 'production';
    window[PRELOADED_AUTH_TOKEN_WINDOW_KEY] = buildToken();
    process.env[ENV_KEY] = buildToken();

    expect((await loadFresh()).getState()).toEqual(CLEARED_AUTH_STATE);
  });

  it('starts a production build that opted in cleared too, as the test image does', async () => {
    process.env.NODE_ENV = 'production';
    process.env[OPT_IN_KEY] = 'true';
    process.env[ENV_KEY] = buildToken();

    expect((await loadFresh()).getState()).toEqual(CLEARED_AUTH_STATE);
  });
});
