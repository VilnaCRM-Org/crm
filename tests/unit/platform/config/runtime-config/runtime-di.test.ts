import appConfig from '@/platform/config/runtime-config/app-config';
import featureFlagService from '@/platform/config/runtime-config/feature-flag-service';
import RUNTIME_TOKENS from '@/platform/config/runtime-config/tokens';

import container from '../../../../integration/platform/helpers/platform-test-container';

describe('runtime configuration tokens in the platform container', () => {
  it('resolves RUNTIME_TOKENS.AppConfig to the app-config module singleton', () => {
    const resolved = container.resolve(RUNTIME_TOKENS.AppConfig);

    expect(resolved).toBe(appConfig);
    expect(container.resolve(RUNTIME_TOKENS.AppConfig)).toBe(resolved);
  });

  it('resolves RUNTIME_TOKENS.FeatureFlagService to the module singleton', () => {
    const resolved = container.resolve(RUNTIME_TOKENS.FeatureFlagService);

    expect(resolved).toBe(featureFlagService);
    expect(container.resolve(RUNTIME_TOKENS.FeatureFlagService)).toBe(resolved);
  });

  it('declares a distinct frozen symbol per runtime binding', () => {
    expect(typeof RUNTIME_TOKENS.AppConfig).toBe('symbol');
    expect(typeof RUNTIME_TOKENS.FeatureFlagService).toBe('symbol');
    expect(RUNTIME_TOKENS.AppConfig).not.toBe(RUNTIME_TOKENS.FeatureFlagService);
    expect(Object.isFrozen(RUNTIME_TOKENS)).toBe(true);
  });
});
