import '../setup';

import sandboxDemoSessionProvider, {
  SandboxDemoSessionProvider,
} from '@/config/env/sandbox-demo-session-provider';
import type { SandboxDemoHost } from '@/config/env/types/sandbox-demo-session';
import type { AuthState } from '@auth/types/auth-store';
import loadIsolated from '@tests/unit/utils/isolated-module';
import {
  PRELOADED_AUTH_TOKEN_WINDOW_KEY,
  preloadedAuthTokenEnvVar,
} from '@tests/utils/seed-preloaded-auth-token';

const STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const demoCredentials = { email: 'demo@vilnacrm.com', password: 'Demo1234' };

const loadAuthState = async (): Promise<AuthState> => {
  const store = await loadIsolated(() => import('@auth/stores/use-auth-store'));

  return store.default.getState();
};

const refusingStorage: SandboxDemoHost['localStorage'] = {
  getItem: () => {
    throw new Error('storage disabled');
  },
  setItem: () => {
    throw new Error('storage disabled');
  },
  removeItem: () => {
    throw new Error('storage disabled');
  },
};

describe('sandbox demo session provider Integration', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env[preloadedAuthTokenEnvVar];
    delete window[PRELOADED_AUTH_TOKEN_WINDOW_KEY];
  });

  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
  });

  afterAll(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('keeps a demo sign-in across a reload of the auth store until sign-out', async () => {
    expect(sandboxDemoSessionProvider.signIn(demoCredentials)).not.toBeNull();
    expect(await loadAuthState()).toMatchObject({ email: demoCredentials.email });

    expect(sandboxDemoSessionProvider.signOut()).toBe(true);
    expect(await loadAuthState()).toMatchObject({ email: '', token: null });
  });

  it('is inert in a production build', () => {
    process.env.NODE_ENV = 'production';
    localStorage.setItem(STORAGE_KEY, demoCredentials.email);
    const provider = new SandboxDemoSessionProvider({ localStorage });

    expect(provider.signIn(demoCredentials)).toBeNull();
    expect(provider.restore()).toBeNull();
  });

  it('degrades to no persistence when storage refuses every call', () => {
    const provider = new SandboxDemoSessionProvider({ localStorage: refusingStorage });

    expect(provider.signIn(demoCredentials)).not.toBeNull();
    expect(provider.restore()).toBeNull();
    expect(provider.signOut()).toBe(false);
    expect(provider.signIn({ ...demoCredentials, password: 'Demo12345' })).toBeNull();
  });
});
