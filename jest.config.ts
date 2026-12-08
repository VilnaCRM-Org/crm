import type { Config } from 'jest';

import { PlatformStagingAliasReader } from './scripts/platform-staging-aliases.ts';

const { TEST_ENV } = process.env;
const platformAliasReader = new PlatformStagingAliasReader(process.cwd());
const platformModuleNameMapper = platformAliasReader.jestModuleNameMapper(
  platformAliasReader.exportsMap()
);
const defaultRoots = ['./tests/unit'];
const rootsMap: Record<string, string[]> = {
  server: ['./tests/apollo-server'],
  integration: ['./tests/integration'],
};

const roots = rootsMap[TEST_ENV ?? ''] ?? defaultRoots;

const testEnvironment =
  TEST_ENV === 'server' ? 'node' : '<rootDir>/tests/jsdom-fetch-environment.cjs';

const defaultTestMatch = ['<rootDir>/tests/unit/**/*.test.{ts,tsx,js,jsx}'];
const testMatchMap: Record<string, string[]> = {
  server: ['<rootDir>/tests/apollo-server/**/*.test.{ts,mts}'],
  integration: ['<rootDir>/tests/integration/**/*.integration.test.{ts,tsx}'],
};

const testMatch = testMatchMap[TEST_ENV ?? ''] ?? defaultTestMatch;

const isIntegration = TEST_ENV === 'integration';
const coverageThreshold = {
  global: {
    branches: 100,
    functions: 100,
    lines: 100,
    statements: 100,
  },
};

let setupFiles: string[] = [];

if (isIntegration) {
  setupFiles = ['<rootDir>/tests/integration/setup.ts'];
} else if (TEST_ENV === 'server') {
  setupFiles = ['<rootDir>/tests/apollo-server/setup.ts'];
} else {
  setupFiles = ['<rootDir>/jest.setup.ts'];
}

const config: Config = {
  preset: 'ts-jest',
  clearMocks: true,
  workerIdleMemoryLimit: '1500MB',
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageProvider: 'babel',
  coveragePathIgnorePatterns: ['/node_modules/'],
  collectCoverageFrom:
    TEST_ENV === 'server'
      ? ['<rootDir>/docker/apollo-server/lib/**/*.{ts,mts}', '!**/*.d.ts']
      : [
          '<rootDir>/src/**/*.{ts,tsx}',
          '<rootDir>/scripts/localization-generator.js',
          '<rootDir>/scripts/ci/ui-toolkit/**/*.mjs',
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
          '!<rootDir>/src/index.tsx',
        ],

  roots,
  testEnvironment,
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
    '^@auth$': '<rootDir>/src/modules/user/features/auth',
    '^@auth/(.*)$': '<rootDir>/src/modules/user/features/auth/$1',
    '^@tests/(.*)$': '<rootDir>/tests/$1',
    '^@notifications/(.*)$': '<rootDir>/src/modules/notifications/features/notifications/$1',
    '/icons/shell/logo-(desktop|mobile)\\.svg$': '<rootDir>/tests/__mocks__/shell-logo-$1.ts',
    '\\.svg$': '<rootDir>/tests/__mocks__/svg-stub.ts',
    '^@scripts/(.*)$': '<rootDir>/scripts/$1',
    '^@stories/(.*)$': '<rootDir>/.storybook/$1',
    '^@vilnacrm/ui-toolkit/([a-z-]+)$': '<rootDir>/node_modules/@vilnacrm/ui-toolkit/build/$1.mjs',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^(\\.{1,2}/.+)\\.js$': '$1',
  },
  coverageThreshold,
};

export default config;
