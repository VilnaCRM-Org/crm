/**
 * Stryker's enriched node environment, not bare `node`: the plain one reports no coverage back to
 * the mutation runner and fails its dry run. jsdom 26 exposes `window` as a non-configurable
 * accessor, so the no-window default can only be reached from an environment that never declares
 * it.
 *
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */
import preloadedAuthTokenSeed from '@/config/env/preloaded-auth-token';
import { buildToken } from '@tests/builders';

const ENV_KEY = 'REACT_APP_LHCI_PRELOADED_AUTH_TOKEN';
const OPT_IN_KEY = 'ENABLE_PRELOADED_AUTH_TOKEN_SEED';

describe('preloaded auth token seed without a window global', () => {
  const originalEnv = process.env[ENV_KEY];

  afterEach(() => {
    if (originalEnv === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = originalEnv;
  });

  it('runs in an environment where no window global is declared', () => {
    expect(typeof globalThis.window).toBe('undefined');
  });

  it('uses the env token by default when window is absent, else null', () => {
    const envToken = buildToken();
    process.env[ENV_KEY] = envToken;
    expect(preloadedAuthTokenSeed.read()).toBe(envToken);

    delete process.env[ENV_KEY];
    expect(preloadedAuthTokenSeed.read()).toBeNull();
  });
});

describe('preloaded auth token seed in a production build', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'production' };
    delete process.env[OPT_IN_KEY];
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns null without the opt-in flag even when the env carries a token', () => {
    process.env[ENV_KEY] = buildToken();

    expect(preloadedAuthTokenSeed.read()).toBeNull();
  });

  it('returns null when the opt-in flag is anything but true', () => {
    process.env[ENV_KEY] = buildToken();
    process.env[OPT_IN_KEY] = 'false';

    expect(preloadedAuthTokenSeed.read()).toBeNull();
  });

  it('seeds the env token once the build opted in', () => {
    const envToken = buildToken();
    process.env[ENV_KEY] = envToken;
    process.env[OPT_IN_KEY] = 'true';

    expect(preloadedAuthTokenSeed.read()).toBe(envToken);
  });
});
