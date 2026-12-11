import '../../../../setup';

import sandboxDemoSessionProvider, {
  SandboxDemoSessionProvider,
} from '@/modules/user/lib/sandbox/sandbox-demo-session-provider';
import loadIsolated from '@tests/unit/utils/isolated-module';
import {
  PRELOADED_AUTH_TOKEN_WINDOW_KEY,
  preloadedAuthTokenEnvVar,
} from '@tests/utils/seed-preloaded-auth-token';
import sessionStore from '@vilnacrm/platform-module/session';
import * as demoRestore from '@vilnacrm/platform-module/session/sandbox-demo-restore-source';
import type { SandboxDemoStorage } from '@vilnacrm/platform-module/session/types';

const STORAGE_KEY = 'vilnacrm.sandbox-demo-session';
const demoCredentials = { email: 'demo@vilnacrm.com', password: 'Demo1234' };
const sandboxHost = 'sandbox-crm-prod-main.s3-website.eu-central-1.amazonaws.com';

const loadSeededToken = async (): Promise<string | null> => {
  const source = await loadIsolated(() => import('@/config/env/session-seed-source'));

  return source.default.read();
};

const refusingStorage: SandboxDemoStorage = {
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

  it('keeps a demo sign-in across a reload of the session seed until it ends', async () => {
    expect(sandboxDemoSessionProvider.signIn(demoCredentials)).not.toBeNull();
    expect(await loadSeededToken()).toBe('sandbox-demo-session-token');

    sessionStore.end('signed-out');

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(await loadSeededToken()).toBeNull();
  });

  it('is active in a production build only on a sandbox S3 website host', () => {
    process.env.NODE_ENV = 'production';
    const restoreOn = (hostname: string): demoRestore.SandboxDemoRestoreSource =>
      new demoRestore.SandboxDemoRestoreSource({ location: { hostname }, localStorage });
    const onHost = (hostname: string): SandboxDemoSessionProvider =>
      new SandboxDemoSessionProvider(restoreOn(hostname));

    expect(onHost(sandboxHost).signIn(demoCredentials)).not.toBeNull();
    expect(restoreOn(sandboxHost).restore()).toBe('sandbox-demo-session-token');
    expect(restoreOn('crm.vilnacrm.com').restore()).toBeNull();
    expect(onHost('sandbox-crm-x.evil.com').signIn(demoCredentials)).toBeNull();
    expect(
      new SandboxDemoSessionProvider(
        new demoRestore.SandboxDemoRestoreSource({ localStorage })
      ).signIn(demoCredentials)
    ).toBeNull();
  });

  it('degrades to no persistence when storage refuses every call', () => {
    const restoreSource = new demoRestore.SandboxDemoRestoreSource({
      localStorage: refusingStorage,
    });
    const provider = new SandboxDemoSessionProvider(restoreSource);

    expect(provider.signIn(demoCredentials)).not.toBeNull();
    expect(restoreSource.restore()).toBeNull();
    expect(restoreSource.forget()).toBe(false);
    expect(provider.signIn({ ...demoCredentials, password: 'Demo12345' })).toBeNull();
  });
});
