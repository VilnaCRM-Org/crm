import type { Config } from 'jest';

import { SourceExportAliasReader } from './scripts/source-export-aliases.ts';

const { TEST_ENV } = process.env;
const platformAliasReader = new SourceExportAliasReader(process.cwd());
const platformModuleNameMapper = platformAliasReader.jestModuleNameMapper(
  platformAliasReader.sourceExports()
);
const isIntegration = TEST_ENV === 'integration';

const roots = isIntegration ? ['./tests/integration'] : ['./tests/unit'];

const testMatch = isIntegration
  ? ['<rootDir>/tests/integration/**/*.integration.test.{ts,tsx}']
  : ['<rootDir>/tests/unit/**/*.test.{ts,tsx,js,jsx}'];

const coverageThreshold = {
  global: {
    branches: 100,
    functions: 100,
    lines: 100,
    statements: 100,
  },
};

const setupFiles = isIntegration
  ? ['<rootDir>/tests/integration/setup.ts']
  : ['<rootDir>/jest.setup.ts'];

const config: Config = {
  preset: 'ts-jest',
  clearMocks: true,
  workerIdleMemoryLimit: '1500MB',
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageProvider: 'babel',
  coveragePathIgnorePatterns: ['/node_modules/'],
  collectCoverageFrom: [
    '<rootDir>/src/**/*.{ts,tsx}',
    '!<rootDir>/src/api/generated/**',
    '!<rootDir>/src/**/types/**',
    '!<rootDir>/src/**/types.ts',
    '!<rootDir>/src/**/theme.ts',
    '!<rootDir>/src/**/styles/**',
    '!<rootDir>/src/**/*.d.ts',
    '!<rootDir>/src/**/*.stories.{ts,tsx}',
    '!<rootDir>/src/**/*.test.{ts,tsx}',
    '!<rootDir>/src/**/__mocks__/**',
    '!<rootDir>/src/**/__fixtures__/**',
    '!<rootDir>/src/test-utils/**',
  ],
  roots,
  testEnvironment: '<rootDir>/tests/jsdom-fetch-environment.cjs',
  testEnvironmentOptions: { customExportConditions: [''] },
  testMatch,
  extensionsToTreatAsEsm: ['.mts'],
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
    '^.+\\.(mts)$': ['ts-jest', { useESM: true }],
    '^.+\\.(js|mjs)$': [
      'babel-jest',
      { presets: [['@babel/preset-env', { targets: { node: 'current' } }]] },
    ],
  },
  transformIgnorePatterns: [
    [
      '/node_modules/(?!',
      '@faker-js/|msw/|@mswjs/|@bundled-es-modules/|until-async/|rettime/|',
      'outvariant/|strict-event-emitter/|headers-polyfill/|is-node-process/|@open-draft/|',
      '@vilnacrm/ui-toolkit/|uuid/',
      ')',
    ].join(''),
    '\\.pnp\\.[^\\/]+$',
  ],
  setupFilesAfterEnv: setupFiles,
  modulePathIgnorePatterns: ['<rootDir>/.stryker-tmp/'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'mts', 'json', 'node'],
  moduleNameMapper: {
    ...platformModuleNameMapper,
    '^@tests/(.*)$': '<rootDir>/tests/$1',
    '^@/platform/(.*)$': '<rootDir>/src/$1',
    '\\.svg$': '<rootDir>/tests/__mocks__/svg-stub.ts',
    '^@vilnacrm/ui-toolkit/([a-z-]+)$': '<rootDir>/node_modules/@vilnacrm/ui-toolkit/build/$1.mjs',
    '^(\\.{1,2}/.+)\\.js$': '$1',
  },
  coverageThreshold,
};

export default config;
