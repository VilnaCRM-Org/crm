import 'reflect-metadata';

import { container } from 'tsyringe';

import runtimeConfigRegistrar from '@vilnacrm/platform-module/runtime-config/di';
import RUNTIME_TOKENS from '@vilnacrm/platform-module/runtime-config/tokens';

describe('the aggregator composes the platform runtime registrar', () => {
  const registrarOnly = container.createChildContainer();
  runtimeConfigRegistrar.register(registrarOnly);

  it.each([
    ['AppConfig', RUNTIME_TOKENS.AppConfig],
    ['FeatureFlagService', RUNTIME_TOKENS.FeatureFlagService],
  ])(
    'resolves RUNTIME_TOKENS.%s to the instance the registrar alone binds',
    async (_name, token) => {
      const { default: aggregated } = await import('@tests/utils/shell-container');

      expect(aggregated.resolve(token)).toBe(registrarOnly.resolve(token));
    }
  );
});
