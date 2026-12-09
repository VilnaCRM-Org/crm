// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import {
  PLATFORM_SPECIFIER,
  PlatformStagingAliasReader,
  type PlatformExportMap,
} from '@scripts/platform-staging-aliases';

import jestConfig from '../../../jest.config';

type Flavor = 'tsconfig' | 'bundler' | 'jest';

interface AliasCheck {
  readonly file: string;
  readonly flavor: Flavor;
  readonly actual: Readonly<Record<string, unknown>>;
  readonly expected: Readonly<Record<string, unknown>>;
}

const root = resolve(__dirname, '..', '..', '..');
const readText = (file: string): string => readFileSync(join(root, file), 'utf8');
const relative = (path: string): string => path.replace(/^\.\//, '');
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const BARE_KEYS = new Set([
  PLATFORM_SPECIFIER,
  `${PLATFORM_SPECIFIER}$`,
  `^${PLATFORM_SPECIFIER}$`,
]);

const aliasErrors = ({ file, flavor, actual, expected }: AliasCheck): string[] => {
  const found = Object.fromEntries(
    Object.entries(actual).filter(([key]) => key.includes(PLATFORM_SPECIFIER))
  );
  const missing = Object.keys(expected)
    .filter((key) => !(key in found))
    .map((key) => `${file}: ${key} is missing`);
  const wrong = Object.keys(expected)
    .filter((key) => key in found && !isDeepStrictEqual(found[key], expected[key]))
    .map((key) => `${file}: ${key} points at ${JSON.stringify(found[key])}`);
  const extra = Object.keys(found)
    .filter((key) => !(key in expected))
    .map((key) => `${file}: ${key} is not an exports key`);
  const inexact =
    flavor === 'bundler'
      ? Object.keys(found)
          .filter((key) => !key.endsWith('$'))
          .map((key) => `${file}: ${key} lacks the $ exact-match suffix`)
      : [];
  const bare = Object.keys(found)
    .filter((key) => BARE_KEYS.has(key))
    .map((key) => `${file}: ${key} maps the bare specifier`);
  return [...missing, ...wrong, ...extra, ...inexact, ...bare];
};

const expectedTsconfig = (exportsMap: PlatformExportMap): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(exportsMap).map(([key, target]) => [
      `${PLATFORM_SPECIFIER}/${relative(key)}`,
      [`./src/platform/${relative(target)}`],
    ])
  );

const expectedJest = (exportsMap: PlatformExportMap): Record<string, string> =>
  Object.fromEntries(
    Object.entries(exportsMap).map(([key, target]) => [
      `^${escapeRegExp(`${PLATFORM_SPECIFIER}/${relative(key)}`).replace('\\*', '(.*)')}$`,
      `<rootDir>/src/platform/${relative(target).replace('*', '$1')}`,
    ])
  );

const expandedEntries = (repoRoot: string, key: string, target: string): [string, string][] => {
  if (!key.includes('*')) {
    return [[relative(key), relative(target)]];
  }
  const [targetHead = '', targetTail = ''] = relative(target).split('*');
  const [keyHead = '', keyTail = ''] = relative(key).split('*');
  return readdirSync(join(repoRoot, 'src/platform', targetHead))
    .filter((name) => name.endsWith(targetTail))
    .sort()
    .map((name) => {
      const stem = name.slice(0, name.length - targetTail.length);
      return [`${keyHead}${stem}${keyTail}`, `${targetHead}${name}`];
    });
};

const expectedBundler = (repoRoot: string, exportsMap: PlatformExportMap): Record<string, string> =>
  Object.fromEntries(
    Object.entries(exportsMap).flatMap(([key, target]) =>
      expandedEntries(repoRoot, key, target).map(([file, path]) => [
        `${PLATFORM_SPECIFIER}/${file}$`,
        join(repoRoot, 'src/platform', path),
      ])
    )
  );

const bundlerAliasErrors = (
  file: string,
  actual: Readonly<Record<string, string>>,
  repoRoot: string,
  exportsMap: PlatformExportMap
): string[] =>
  aliasErrors({ file, flavor: 'bundler', actual, expected: expectedBundler(repoRoot, exportsMap) });

const resolveJest = (mapper: Record<string, string>, specifier: string): string | undefined => {
  const entry = Object.entries(mapper).find(([pattern]) => new RegExp(pattern).test(specifier));
  return entry && specifier.replace(new RegExp(entry[0]), entry[1]);
};

const resolveBundler = (aliases: Record<string, string>, specifier: string): string | undefined => {
  const entry = Object.entries(aliases).find(([key]) =>
    key.endsWith('$')
      ? specifier === key.slice(0, -1)
      : specifier === key || specifier.startsWith(`${key}/`)
  );
  return entry && entry[1] + specifier.slice(entry[0].replace(/\$$/, '').length);
};

const FIXTURE_EXPORTS: PlatformExportMap = {
  './di': './di/use-service.ts',
  './di/container': './di/container-provider.ts',
  './ui/ui-footer/i18n/*.json': './ui/ui-footer/i18n/*.json',
};

const fixtureRoot = (exportsMap: PlatformExportMap | null): string => {
  const folder = mkdtempSync(join(tmpdir(), 'platform-specifier-'));
  mkdirSync(join(folder, 'src/platform/ui/ui-footer/i18n'), { recursive: true });
  writeFileSync(join(folder, 'src/platform/ui/ui-footer/i18n/uk.json'), '{}');
  writeFileSync(join(folder, 'src/platform/ui/ui-footer/i18n/en.json'), '{}');
  writeFileSync(join(folder, 'src/platform/ui/ui-footer/i18n/README.md'), '');
  const manifest = { name: PLATFORM_SPECIFIER, ...(exportsMap ? { exports: exportsMap } : {}) };
  writeFileSync(join(folder, 'src/platform/package.json'), JSON.stringify(manifest));
  return folder;
};

const PACKING = /\b(?:pack|tar|upload(?:-artifact)?)\b/;
const PLATFORM_PATH = /src\/platform|crm-platform/;

const packingLines = (text: string): string[] =>
  text.split('\n').filter((line) => PACKING.test(line) && PLATFORM_PATH.test(line));

const RELEASE_SURFACES = [
  'Makefile',
  '.github/workflows/autorelease.yml',
  '.github/workflows/main-verification.yml',
];

describe('platform staging package (Story 2.1)', () => {
  const manifest = JSON.parse(readText('src/platform/package.json')) as Record<string, unknown>;
  const reader = new PlatformStagingAliasReader(root);
  const exportsMap = reader.exportsMap();

  it('declares @vilnacrm/crm-platform as a private 0.0.0 staging package', () => {
    expect(manifest).toEqual({
      name: '@vilnacrm/crm-platform',
      version: '0.0.0',
      private: true,
      exports: manifest.exports,
    });
    expect(Object.keys(exportsMap)).not.toContain('.');
    expect(exportsMap).toEqual(manifest.exports);
  });

  it('holds tsconfig.paths.json to the exports map', () => {
    const { paths } = JSON.parse(readText('tsconfig.paths.json')).compilerOptions as {
      readonly paths: Record<string, string[]>;
    };

    expect(paths['@/*']).toEqual(['./src/*']);
    expect(
      aliasErrors({
        file: 'tsconfig.paths.json',
        flavor: 'tsconfig',
        actual: paths,
        expected: expectedTsconfig(exportsMap),
      })
    ).toEqual([]);
  });

  it('holds the jest moduleNameMapper to the exports map', () => {
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;

    expect(mapper['^@/(.*)$']).toBe('<rootDir>/src/$1');
    expect(
      aliasErrors({
        file: 'jest.config.ts',
        flavor: 'jest',
        actual: mapper,
        expected: expectedJest(exportsMap),
      })
    ).toEqual([]);
  });

  it.each([
    [
      'rsbuild.config.ts',
      'new PlatformStagingAliasReader(__dirname)',
      './scripts/platform-staging-aliases',
    ],
    [
      '.storybook/main.ts',
      "new PlatformStagingAliasReader(path.resolve(import.meta.dirname, '..'))",
      '../scripts/platform-staging-aliases.ts',
    ],
  ])('%s spreads the generated bundler aliases into resolve.alias', (file, construction, from) => {
    const source = readText(file);

    expect(source).toContain(`import { PlatformStagingAliasReader } from '${from}';`);
    expect(source).toContain(construction);
    expect(source).toContain(
      'const platformAliases = platformAliasReader.bundlerAliases(' +
        'platformAliasReader.exportsMap());'
    );
    expect(source).toMatch(
      /alias(?:: | = )\{\n(?:\s+\.\.\.config\.resolve\.alias,\n)?\s+\.\.\.platformAliases,/
    );
    expect(bundlerAliasErrors(file, reader.bundlerAliases(exportsMap), root, exportsMap)).toEqual(
      []
    );
  });

  it('imports the shared reader into jest.config.ts with an explicit extension', () => {
    expect(readText('jest.config.ts')).toContain(
      "import { PlatformStagingAliasReader } from './scripts/platform-staging-aliases.ts';"
    );
  });

  it.each([
    ['@vilnacrm/crm-platform/errors', 'errors/index.ts'],
    ['@vilnacrm/crm-platform/errors/tokens', 'errors/tokens.ts'],
    ['@vilnacrm/crm-platform/errors/abort-error-detector', 'errors/abort-error-detector.ts'],
    ['@vilnacrm/crm-platform/errors/di', 'errors/di.ts'],
    ['@vilnacrm/crm-platform/runtime-config', 'runtime-config/app-config-source.ts'],
    ['@vilnacrm/crm-platform/runtime-config/di', 'runtime-config/di.ts'],
    ['@vilnacrm/crm-platform/runtime-config/tokens', 'runtime-config/tokens.ts'],
    [
      '@vilnacrm/crm-platform/runtime-config/feature-flag-service',
      'runtime-config/feature-flag-service.ts',
    ],
    ['@vilnacrm/crm-platform/runtime-config/types', 'runtime-config/types/index.ts'],
    ['@vilnacrm/crm-platform/env', 'env/index.ts'],
    ['@vilnacrm/crm-platform/env/raw-env', 'env/raw-env.ts'],
    ['@vilnacrm/crm-platform/config/zod', 'config/zod.ts'],
    ['@vilnacrm/crm-platform/di/types', 'di/types/index.ts'],
    ['@vilnacrm/crm-platform/https-client', 'https-client/tokens.ts'],
    ['@vilnacrm/crm-platform/https-client/http-error', 'https-client/http-error.ts'],
    ['@vilnacrm/crm-platform/https-client/http-error-guard', 'https-client/http-error-guard.ts'],
    [
      '@vilnacrm/crm-platform/https-client/deadline-fetch-adapter',
      'https-client/deadline-fetch-adapter.ts',
    ],
    ['@vilnacrm/crm-platform/https-client/di', 'https-client/di.ts'],
    ['@vilnacrm/crm-platform/resilience', 'resilience/request-retry-service.ts'],
    ['@vilnacrm/crm-platform/resilience/di', 'resilience/di.ts'],
    ['@vilnacrm/crm-platform/error-handling', 'error/index.ts'],
    ['@vilnacrm/crm-platform/error/tokens', 'error/tokens.ts'],
    ['@vilnacrm/crm-platform/error/di', 'error/di.ts'],
    ['@vilnacrm/crm-platform/error-reporting', 'error-reporting/index.ts'],
    ['@vilnacrm/crm-platform/error-reporting/di', 'error-reporting/di.ts'],
    ['@vilnacrm/crm-platform/security-events', 'security-events/security-event-core.ts'],
    ['@vilnacrm/crm-platform/security-events/tokens', 'security-events/tokens.ts'],
    ['@vilnacrm/crm-platform/security-events/di', 'security-events/di.ts'],
    ['@vilnacrm/crm-platform/locale', 'locale-formatter/locale-formatter-core.ts'],
    ['@vilnacrm/crm-platform/locale-formatter/di', 'locale-formatter/di.ts'],
    ['@vilnacrm/crm-platform/types/https-client', 'types/https-client/index.ts'],
    ['@vilnacrm/crm-platform/types/security-events', 'types/security-events/index.ts'],
    ['@vilnacrm/crm-platform/observability', 'observability/observability-core.ts'],
    ['@vilnacrm/crm-platform/observability/di', 'observability/di.ts'],
    ['@vilnacrm/crm-platform/observability/tokens', 'observability/tokens.ts'],
    [
      '@vilnacrm/crm-platform/observability/correlation-id-provider',
      'observability/correlation-id-provider.ts',
    ],
    [
      '@vilnacrm/crm-platform/observability/session-correlation',
      'observability/session-correlation.ts',
    ],
    [
      '@vilnacrm/crm-platform/observability/unseen-failure-reporter',
      'observability/unseen-failure-reporter.ts',
    ],
    ['@vilnacrm/crm-platform/observability/pii-scrubber', 'observability/pii-scrubber.ts'],
    ['@vilnacrm/crm-platform/observability/types', 'observability/types/index.ts'],
    ['@vilnacrm/crm-platform/types/observability', 'types/observability/index.ts'],
    ['@vilnacrm/crm-platform/reliability', 'reliability/chunk-retry-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/page-reload-navigator',
      'reliability/page-reload-navigator.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/recovery-strategy-detector',
      'reliability/recovery-strategy-detector.ts',
    ],
    ['@vilnacrm/crm-platform/reliability/reload-once-guard', 'reliability/reload-once-guard.ts'],
    [
      '@vilnacrm/crm-platform/reliability/reloading-chunk-loader',
      'reliability/reloading-chunk-loader.ts',
    ],
    ['@vilnacrm/crm-platform/reliability/font-face-loader', 'reliability/font-face-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/post-load-prefetcher',
      'reliability/post-load-prefetcher.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/request-deadline-factory',
      'reliability/request-deadline-factory.ts',
    ],
    ['@vilnacrm/crm-platform/reliability/types', 'reliability/types/index.ts'],
    ['@vilnacrm/crm-platform/connectivity', 'connectivity/use-connectivity-store.ts'],
    [
      '@vilnacrm/crm-platform/connectivity/browser-connectivity-adapter',
      'connectivity/browser-connectivity-adapter.ts',
    ],
    ['@vilnacrm/crm-platform/connectivity/types', 'connectivity/types/index.ts'],
    ['@vilnacrm/crm-platform/locale-catalog', 'locale-catalog/lazy-catalog-loader.ts'],
    ['@vilnacrm/crm-platform/live-region/alternating-mark', 'live-region/alternating-mark.ts'],
    ['@vilnacrm/crm-platform/notifications', 'notifications/use-notification-outlet-store.ts'],
    [
      '@vilnacrm/crm-platform/notifications/notification-values-adapter',
      'notifications/notification-values-adapter.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications/notification-outlet-actions',
      'notifications/notification-outlet-actions.ts',
    ],
    ['@vilnacrm/crm-platform/notifications/types', 'notifications/types/index.ts'],
    ['@vilnacrm/crm-platform/hooks/use-page-title', 'hooks/use-page-title.ts'],
    ['@vilnacrm/crm-platform/hooks/use-arrival-focus', 'hooks/use-arrival-focus.ts'],
    ['@vilnacrm/crm-platform/hooks/use-notifications', 'hooks/use-notifications.ts'],
    ['@vilnacrm/crm-platform/hooks/use-focus-on-mount', 'hooks/use-focus-on-mount.ts'],
    ['@vilnacrm/crm-platform/hooks/types', 'hooks/types/index.ts'],
    ['@vilnacrm/crm-platform/routes', 'routes/types/navigation-state.ts'],
    ['@vilnacrm/crm-platform/di', 'di/use-service.ts'],
    ['@vilnacrm/crm-platform/di/container', 'di/container-provider.ts'],
  ])('maps %s to its own staging target in every config (Story 2.4)', (specifier, target) => {
    const { paths } = JSON.parse(readText('tsconfig.paths.json')).compilerOptions as {
      readonly paths: Record<string, string[]>;
    };
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;

    expect(paths[specifier]).toEqual([`./src/platform/${target}`]);
    expect(resolveJest(mapper, specifier)).toBe(`<rootDir>/src/platform/${target}`);
    expect(resolveBundler(reader.bundlerAliases(exportsMap), specifier)).toBe(
      join(root, 'src/platform', target)
    );
  });

  it.each([
    ['@vilnacrm/crm-platform/runtime-config/types', 'runtime-config/app-config-source.ts'],
    ['@vilnacrm/crm-platform/di/types', null],
    ['@vilnacrm/crm-platform/runtime-config/app-config', 'runtime-config/app-config-source.ts'],
    ['@vilnacrm/crm-platform/di', null],
    ['@vilnacrm/crm-platform/https-client/fetch-https-client', 'https-client/tokens.ts'],
    ['@vilnacrm/crm-platform/resilience/tokens', 'resilience/request-retry-service.ts'],
    ['@vilnacrm/crm-platform/error-reporting/boundary-error-reporter', 'error-reporting/index.ts'],
    [
      '@vilnacrm/crm-platform/security-events/security-event-signal',
      'security-events/security-event-core.ts',
    ],
    ['@vilnacrm/crm-platform/locale/tokens', 'locale-formatter/locale-formatter-core.ts'],
    ['@vilnacrm/crm-platform/observability/tokens', 'observability/observability-core.ts'],
    ['@vilnacrm/crm-platform/observability/sentry-client', 'observability/observability-core.ts'],
    ['@vilnacrm/crm-platform/hooks/use-page-title', null],
    ['@vilnacrm/crm-platform/reliability/types', 'reliability/chunk-retry-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/chunk-load-error-detector',
      'reliability/chunk-retry-loader.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications/types',
      'notifications/use-notification-outlet-store.ts',
    ],
    ['@vilnacrm/crm-platform/hooks/use-async-list', null],
    ['@vilnacrm/crm-platform/routes/types', 'routes/types/navigation-state.ts'],
    ['@vilnacrm/crm-platform/di/container', 'di/use-service.ts'],
    ['@vilnacrm/crm-platform/di/use-service', 'di/use-service.ts'],
  ])('never resolves %s as a subpath of a shorter key', (specifier, shorterTarget) => {
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;
    const aliases = reader.bundlerAliases(exportsMap);
    const own = exportsMap[`./${specifier.slice('@vilnacrm/crm-platform/'.length)}`];
    const expected = own === undefined ? undefined : `src/platform/${own.slice(2)}`;

    expect(resolveJest(mapper, specifier)).toBe(expected && `<rootDir>/${expected}`);
    expect(resolveBundler(aliases, specifier)).toBe(expected && join(root, expected));
    expect(expected).not.toBe(shorterTarget && `src/platform/${shorterTarget}`);
  });

  it('never resolves an errors subpath through the ./errors entry', () => {
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;
    const aliases = reader.bundlerAliases(exportsMap);

    expect(resolveJest(mapper, '@vilnacrm/crm-platform/errors/api-error')).toBeUndefined();
    expect(resolveBundler(aliases, '@vilnacrm/crm-platform/errors/api-error')).toBeUndefined();
    expect(resolveJest(mapper, '@vilnacrm/crm-platform/errors/tokens')).not.toBe(
      '<rootDir>/src/platform/errors/index.ts'
    );
  });

  it('fails the real rspack aliases once the ./di key loses its $ suffix (Story 2.9)', () => {
    const bundler = reader.bundlerAliases(exportsMap);
    const actual = Object.fromEntries(
      Object.entries(bundler).map(([key, value]) => [
        key === '@vilnacrm/crm-platform/di$' ? '@vilnacrm/crm-platform/di' : key,
        value,
      ])
    );

    expect(
      aliasErrors({ file: 'rsbuild.config.ts', flavor: 'bundler', actual, expected: bundler })
    ).toEqual([
      'rsbuild.config.ts: @vilnacrm/crm-platform/di$ is missing',
      'rsbuild.config.ts: @vilnacrm/crm-platform/di is not an exports key',
      'rsbuild.config.ts: @vilnacrm/crm-platform/di lacks the $ exact-match suffix',
    ]);
    expect(resolveBundler(actual, '@vilnacrm/crm-platform/di/container')).toBe(
      `${join(root, 'src/platform/di/use-service.ts')}/container`
    );
  });

  it('excludes no platform file from coverage', () => {
    const patterns = jestConfig.collectCoverageFrom as string[];

    expect(patterns).toContain('<rootDir>/src/**/*.{ts,tsx}');
    expect(patterns.filter((pattern) => pattern.includes('platform'))).toEqual([]);
  });
});

describe('platform alias generator on a fixture exports map', () => {
  const folder = fixtureRoot(FIXTURE_EXPORTS);
  const reader = new PlatformStagingAliasReader(folder);

  it('reads the fixture exports map, and an empty map when there is none', () => {
    expect(reader.exportsMap()).toEqual(FIXTURE_EXPORTS);
    expect(new PlatformStagingAliasReader(fixtureRoot(null)).exportsMap()).toEqual({});
  });

  it('writes one exact tsconfig path per key', () => {
    expect(reader.tsconfigPaths(FIXTURE_EXPORTS)).toEqual({
      '@vilnacrm/crm-platform/di': ['./src/platform/di/use-service.ts'],
      '@vilnacrm/crm-platform/di/container': ['./src/platform/di/container-provider.ts'],
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/*.json': [
        './src/platform/ui/ui-footer/i18n/*.json',
      ],
    });
  });

  it('writes $-exact bundler aliases and expands a one-* key to its files', () => {
    expect(reader.bundlerAliases(FIXTURE_EXPORTS)).toEqual({
      '@vilnacrm/crm-platform/di$': join(folder, 'src/platform/di/use-service.ts'),
      '@vilnacrm/crm-platform/di/container$': join(folder, 'src/platform/di/container-provider.ts'),
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/en.json$': join(
        folder,
        'src/platform/ui/ui-footer/i18n/en.json'
      ),
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/uk.json$': join(
        folder,
        'src/platform/ui/ui-footer/i18n/uk.json'
      ),
    });
  });

  it('writes anchored jest patterns, the one-* key as a capture group', () => {
    expect(reader.jestModuleNameMapper(FIXTURE_EXPORTS)).toEqual({
      '^@vilnacrm/crm-platform/di$': '<rootDir>/src/platform/di/use-service.ts',
      '^@vilnacrm/crm-platform/di/container$': '<rootDir>/src/platform/di/container-provider.ts',
      '^@vilnacrm/crm-platform/ui/ui-footer/i18n/(.*)\\.json$':
        '<rootDir>/src/platform/ui/ui-footer/i18n/$1.json',
    });
    expect(reader.jestModuleNameMapper(FIXTURE_EXPORTS)).toEqual(expectedJest(FIXTURE_EXPORTS));
  });

  it('resolves ./di and ./di/container to their own targets in jest and the bundlers', () => {
    const mapper = reader.jestModuleNameMapper(FIXTURE_EXPORTS);
    const aliases = reader.bundlerAliases(FIXTURE_EXPORTS);

    expect(resolveJest(mapper, '@vilnacrm/crm-platform/di')).toBe(
      '<rootDir>/src/platform/di/use-service.ts'
    );
    expect(resolveJest(mapper, '@vilnacrm/crm-platform/di/container')).toBe(
      '<rootDir>/src/platform/di/container-provider.ts'
    );
    expect(resolveJest(mapper, '@vilnacrm/crm-platform/ui/ui-footer/i18n/uk.json')).toBe(
      '<rootDir>/src/platform/ui/ui-footer/i18n/uk.json'
    );
    expect(resolveJest(mapper, '@vilnacrm/crm-platform')).toBeUndefined();
    expect(resolveBundler(aliases, '@vilnacrm/crm-platform/di')).toBe(
      join(folder, 'src/platform/di/use-service.ts')
    );
    expect(resolveBundler(aliases, '@vilnacrm/crm-platform/di/container')).toBe(
      join(folder, 'src/platform/di/container-provider.ts')
    );
    expect(resolveBundler(aliases, '@vilnacrm/crm-platform')).toBeUndefined();
  });

  it('holds the generated bundler aliases to the independent expansion of a one-* key', () => {
    expect(Object.keys(expectedBundler(folder, FIXTURE_EXPORTS)).sort()).toEqual([
      '@vilnacrm/crm-platform/di$',
      '@vilnacrm/crm-platform/di/container$',
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/en.json$',
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/uk.json$',
    ]);
    expect(
      bundlerAliasErrors(
        'rsbuild.config.ts',
        reader.bundlerAliases(FIXTURE_EXPORTS),
        folder,
        FIXTURE_EXPORTS
      )
    ).toEqual([]);
  });

  it('fails a bundler alias set whose one-* key is left unexpanded', () => {
    const unexpanded = {
      '@vilnacrm/crm-platform/di$': join(folder, 'src/platform/di/use-service.ts'),
      '@vilnacrm/crm-platform/di/container$': join(folder, 'src/platform/di/container-provider.ts'),
      '@vilnacrm/crm-platform/ui/ui-footer/i18n/*.json$': join(
        folder,
        'src/platform/ui/ui-footer/i18n/*.json'
      ),
    };

    expect(bundlerAliasErrors('rsbuild.config.ts', unexpanded, folder, FIXTURE_EXPORTS)).toEqual([
      'rsbuild.config.ts: @vilnacrm/crm-platform/ui/ui-footer/i18n/en.json$ is missing',
      'rsbuild.config.ts: @vilnacrm/crm-platform/ui/ui-footer/i18n/uk.json$ is missing',
      'rsbuild.config.ts: @vilnacrm/crm-platform/ui/ui-footer/i18n/*.json$ is not an exports key',
    ]);
  });

  it('lets a $-less alias capture the subpath, which is why the checker demands $', () => {
    const inexact = { '@vilnacrm/crm-platform/di': join(folder, 'src/platform/di/use-service.ts') };

    expect(resolveBundler(inexact, '@vilnacrm/crm-platform/di/container')).toBe(
      `${join(folder, 'src/platform/di/use-service.ts')}/container`
    );
  });
});

describe('platform alias checker must-fail table', () => {
  const folder = fixtureRoot(FIXTURE_EXPORTS);
  const reader = new PlatformStagingAliasReader(folder);
  const tsconfig = expectedTsconfig(FIXTURE_EXPORTS);
  const bundler = reader.bundlerAliases(FIXTURE_EXPORTS);
  const container = '@vilnacrm/crm-platform/di/container';

  it('passes the unmodified copies', () => {
    expect(
      aliasErrors({
        file: 'tsconfig.paths.json',
        flavor: 'tsconfig',
        actual: tsconfig,
        expected: tsconfig,
      })
    ).toEqual([]);
    expect(
      aliasErrors({
        file: 'rsbuild.config.ts',
        flavor: 'bundler',
        actual: bundler,
        expected: bundler,
      })
    ).toEqual([]);
  });

  it.each([
    [
      'a missing key',
      Object.fromEntries(Object.entries(tsconfig).filter(([key]) => key !== container)),
      [`tsconfig.paths.json: ${container} is missing`],
    ],
    [
      'a key pointing at another target',
      { ...tsconfig, [container]: ['./src/platform/di/use-service.ts'] },
      [`tsconfig.paths.json: ${container} points at ["./src/platform/di/use-service.ts"]`],
    ],
    [
      'a wildcard entry that is not an exports key',
      { ...tsconfig, '@vilnacrm/crm-platform/*': ['./src/platform/*'] },
      ['tsconfig.paths.json: @vilnacrm/crm-platform/* is not an exports key'],
    ],
    [
      'the bare specifier',
      { ...tsconfig, '@vilnacrm/crm-platform': ['./src/platform/index.ts'] },
      [
        'tsconfig.paths.json: @vilnacrm/crm-platform is not an exports key',
        'tsconfig.paths.json: @vilnacrm/crm-platform maps the bare specifier',
      ],
    ],
  ])('fails tsconfig.paths.json with %s', (_name, actual, errors) => {
    expect(
      aliasErrors({ file: 'tsconfig.paths.json', flavor: 'tsconfig', actual, expected: tsconfig })
    ).toEqual(errors);
  });

  it('fails an rspack copy whose exact key lacks $, naming the file and the key', () => {
    const target = bundler[`${container}$`];
    const actual = Object.fromEntries(
      Object.entries(bundler).map(([key, value]) => [
        key === `${container}$` ? container : key,
        value,
      ])
    );

    expect(
      aliasErrors({ file: 'rsbuild.config.ts', flavor: 'bundler', actual, expected: bundler })
    ).toEqual([
      `rsbuild.config.ts: ${container}$ is missing`,
      `rsbuild.config.ts: ${container} is not an exports key`,
      `rsbuild.config.ts: ${container} lacks the $ exact-match suffix`,
    ]);
    expect(target).toBe(join(folder, 'src/platform/di/container-provider.ts'));
  });

  it('fails a jest copy whose pattern points at another target', () => {
    const expected = expectedJest(FIXTURE_EXPORTS);
    const actual = { ...expected, [`^${escapeRegExp(container)}$`]: '<rootDir>/src/platform/x.ts' };

    expect(aliasErrors({ file: 'jest.config.ts', flavor: 'jest', actual, expected })).toEqual([
      `jest.config.ts: ^${escapeRegExp(container)}$ points at "<rootDir>/src/platform/x.ts"`,
    ]);
  });
});

describe('nothing packs src/platform (Story 2.1 AC 4)', () => {
  it.each(RELEASE_SURFACES)('%s packs, tars and uploads no platform path', (file) => {
    expect(packingLines(readText(file))).toEqual([]);
  });

  it('flags a step that tars src/platform', () => {
    const fixture = 'release-tarball:\n\ttar -czf platform.tgz src/platform\n\techo done\n';

    expect(packingLines(fixture)).toEqual(['\ttar -czf platform.tgz src/platform']);
    expect(packingLines('      - run: bun pm pack --cwd src/platform\n')).toHaveLength(1);
    expect(packingLines('      - uses: actions/upload-artifact # crm-platform\n')).toHaveLength(1);
  });
});
