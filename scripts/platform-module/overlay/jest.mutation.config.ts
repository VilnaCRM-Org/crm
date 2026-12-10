import { createRequire } from 'node:module';

import type { Config } from 'jest';

import base from './jest.config.ts';

const requireFromConfig = createRequire(import.meta.url);

const inheritedConfig: Config = { ...base };
delete inheritedConfig.coverageThreshold;

const config: Config = {
  ...inheritedConfig,
  roots: ['./tests/unit', './tests/integration'],
  testMatch: [
    '<rootDir>/tests/unit/**/*.test.{ts,tsx,js,jsx}',
    '<rootDir>/tests/integration/**/*.integration.test.{ts,tsx}',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
    '/tests/unit/tooling/',
    '/tests/unit/scripts/',
    '/tests/unit/config/eslint-policy\\.test\\.ts$',
  ],
  testEnvironment: requireFromConfig.resolve('./tests/jsdom-fetch-environment.cjs'),
  setupFilesAfterEnv: ['<rootDir>/tests/mutation/setup.ts'],
  transform: {
    ...inheritedConfig.transform,
    '^.+\\.(ts|tsx)$': ['ts-jest', { isolatedModules: true }],
  },
  collectCoverage: false,
};

export default config;
