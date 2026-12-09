// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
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
    ['@vilnacrm/crm-platform/api-errors', 'lib/api-errors/index.ts'],
    ['@vilnacrm/crm-platform/error-parsing/tokens', 'utils/error-parsing/tokens.ts'],
    [
      '@vilnacrm/crm-platform/error-parsing/abort-error-detector',
      'utils/error-parsing/abort-error-detector.ts',
    ],
    ['@vilnacrm/crm-platform/error-parsing/di', 'utils/error-parsing/di.ts'],
    ['@vilnacrm/crm-platform/error-parsing/types', 'types/error-parsing/index.ts'],
    ['@vilnacrm/crm-platform/runtime-config', 'config/runtime-config/app-config-source.ts'],
    ['@vilnacrm/crm-platform/runtime-config/di', 'config/runtime-config/di.ts'],
    ['@vilnacrm/crm-platform/runtime-config/tokens', 'config/runtime-config/tokens.ts'],
    [
      '@vilnacrm/crm-platform/runtime-config/feature-flag-service',
      'config/runtime-config/feature-flag-service.ts',
    ],
    ['@vilnacrm/crm-platform/runtime-config/types', 'types/runtime-config/index.ts'],
    ['@vilnacrm/crm-platform/env', 'config/env/index.ts'],
    ['@vilnacrm/crm-platform/env/raw-env', 'config/env/raw-env.ts'],
    ['@vilnacrm/crm-platform/config/zod', 'config/zod.ts'],
    ['@vilnacrm/crm-platform/di/types', 'types/di/index.ts'],
    ['@vilnacrm/crm-platform/https-client', 'lib/https-client/tokens.ts'],
    ['@vilnacrm/crm-platform/https-client/http-error', 'lib/https-client/http-error.ts'],
    [
      '@vilnacrm/crm-platform/https-client/http-error-guard',
      'lib/https-client/http-error-guard.ts',
    ],
    [
      '@vilnacrm/crm-platform/https-client/deadline-fetch-adapter',
      'lib/https-client/deadline-fetch-adapter.ts',
    ],
    ['@vilnacrm/crm-platform/https-client/di', 'lib/https-client/di.ts'],
    ['@vilnacrm/crm-platform/resilience', 'lib/resilience/request-retry-service.ts'],
    ['@vilnacrm/crm-platform/resilience/di', 'lib/resilience/di.ts'],
    ['@vilnacrm/crm-platform/error-handling', 'lib/error-handling/index.ts'],
    ['@vilnacrm/crm-platform/error-handling/tokens', 'lib/error-handling/tokens.ts'],
    ['@vilnacrm/crm-platform/error-handling/di', 'lib/error-handling/di.ts'],
    ['@vilnacrm/crm-platform/error-reporting', 'lib/error-reporting/index.ts'],
    ['@vilnacrm/crm-platform/error-reporting/di', 'lib/error-reporting/di.ts'],
    ['@vilnacrm/crm-platform/security-events', 'lib/security-events/security-event-core.ts'],
    ['@vilnacrm/crm-platform/security-events/tokens', 'lib/security-events/tokens.ts'],
    ['@vilnacrm/crm-platform/security-events/di', 'lib/security-events/di.ts'],
    ['@vilnacrm/crm-platform/locale', 'lib/locale-formatter/locale-formatter-core.ts'],
    ['@vilnacrm/crm-platform/locale-formatter/di', 'lib/locale-formatter/di.ts'],
    ['@vilnacrm/crm-platform/https-client/types', 'types/https-client/index.ts'],
    ['@vilnacrm/crm-platform/security-events/types', 'types/security-events/index.ts'],
    ['@vilnacrm/crm-platform/observability', 'lib/observability/observability-core.ts'],
    ['@vilnacrm/crm-platform/observability/di', 'lib/observability/di.ts'],
    ['@vilnacrm/crm-platform/observability/tokens', 'lib/observability/tokens.ts'],
    [
      '@vilnacrm/crm-platform/observability/correlation-id-provider',
      'lib/observability/correlation-id-provider.ts',
    ],
    [
      '@vilnacrm/crm-platform/observability/session-correlation',
      'lib/observability/session-correlation.ts',
    ],
    [
      '@vilnacrm/crm-platform/observability/unseen-failure-reporter',
      'lib/observability/unseen-failure-reporter.ts',
    ],
    ['@vilnacrm/crm-platform/observability/pii-scrubber', 'lib/observability/pii-scrubber.ts'],
    ['@vilnacrm/crm-platform/observability/types', 'types/observability/index.ts'],
    ['@vilnacrm/crm-platform/reliability', 'lib/reliability/chunk-retry-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/page-reload-navigator',
      'lib/reliability/page-reload-navigator.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/recovery-strategy-detector',
      'lib/reliability/recovery-strategy-detector.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/reload-once-guard',
      'lib/reliability/reload-once-guard.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/reloading-chunk-loader',
      'lib/reliability/reloading-chunk-loader.ts',
    ],
    ['@vilnacrm/crm-platform/reliability/font-face-loader', 'lib/reliability/font-face-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/post-load-prefetcher',
      'lib/reliability/post-load-prefetcher.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/request-deadline-factory',
      'lib/reliability/request-deadline-factory.ts',
    ],
    ['@vilnacrm/crm-platform/reliability/types', 'types/reliability/index.ts'],
    [
      '@vilnacrm/crm-platform/connectivity',
      'features/connectivity/stores/use-connectivity-store.ts',
    ],
    [
      '@vilnacrm/crm-platform/connectivity/browser-connectivity-adapter',
      'features/connectivity/utils/browser-connectivity-adapter.ts',
    ],
    ['@vilnacrm/crm-platform/connectivity/types', 'features/connectivity/types/index.ts'],
    ['@vilnacrm/crm-platform/locale-catalog', 'lib/locale-catalog/lazy-catalog-loader.ts'],
    [
      '@vilnacrm/crm-platform/live-region/alternating-mark',
      'utils/live-region/alternating-mark.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications',
      'features/notification-outlet/stores/use-notification-outlet-store.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications/notification-values-adapter',
      'features/notification-outlet/utils/notification-values-adapter.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications/notification-outlet-actions',
      'features/notification-outlet/stores/notification-outlet-actions.ts',
    ],
    ['@vilnacrm/crm-platform/notifications/types', 'features/notification-outlet/types/index.ts'],
    ['@vilnacrm/crm-platform/hooks/use-page-title', 'hooks/use-page-title.ts'],
    ['@vilnacrm/crm-platform/hooks/use-arrival-focus', 'hooks/use-arrival-focus.ts'],
    [
      '@vilnacrm/crm-platform/hooks/use-notifications',
      'features/notification-outlet/hooks/use-notifications.ts',
    ],
    ['@vilnacrm/crm-platform/hooks/use-focus-on-mount', 'hooks/use-focus-on-mount.ts'],
    ['@vilnacrm/crm-platform/routes', 'lib/routing/index.ts'],
    ['@vilnacrm/crm-platform/di', 'hooks/use-service.ts'],
    ['@vilnacrm/crm-platform/di/container', 'lib/di/container-provider.ts'],
    ['@vilnacrm/crm-platform/ui/ui-button', 'components/ui-button/index.tsx'],
    ['@vilnacrm/crm-platform/ui/ui-button/phone-media', 'components/ui-button/phone-media.ts'],
    ['@vilnacrm/crm-platform/ui/ui-live-status', 'components/ui-live-status/index.tsx'],
    ['@vilnacrm/crm-platform/ui/ui-link', 'components/ui-link/index.tsx'],
    ['@vilnacrm/crm-platform/ui/route-fallback', 'components/route-fallback/index.tsx'],
    ['@vilnacrm/crm-platform/ui/ui-breakpoints', 'components/ui-breakpoints/index.ts'],
    ['@vilnacrm/crm-platform/ui/ui-typography', 'components/ui-typography/index.tsx'],
    ['@vilnacrm/crm-platform/ui/ui-container', 'components/ui-container/index.tsx'],
    ['@vilnacrm/crm-platform/ui/render-with-theme', 'components/render-with-theme.tsx'],
    ['@vilnacrm/crm-platform/ui/error-boundary', 'components/error-boundary/ui-error-boundary.tsx'],
    [
      '@vilnacrm/crm-platform/ui/error-boundary/error-fallback',
      'components/error-boundary/error-fallback.tsx',
    ],
    ['@vilnacrm/crm-platform/ui/error-boundary/styles', 'components/error-boundary/styles.ts'],
    ['@vilnacrm/crm-platform/ui/error-boundary/types', 'components/types/error-boundary/index.ts'],
    [
      '@vilnacrm/crm-platform/ui/notification-outlet',
      'features/notification-outlet/components/notification-outlet/index.tsx',
    ],
    ['@vilnacrm/crm-platform/ui/types', 'components/types/index.ts'],
    ['@vilnacrm/crm-platform/ui/theme', 'lib/theme/theme.ts'],
    ['@vilnacrm/crm-platform/ui/theme/colors', 'lib/theme/colors.ts'],
    ['@vilnacrm/crm-platform/ui/theme/focus-ring', 'lib/theme/focus-ring.ts'],
    [
      '@vilnacrm/crm-platform/ui/theme/mui-theme-shell-loader',
      'lib/theme/mui-theme-shell-loader.ts',
    ],
    ['@vilnacrm/crm-platform/ui/theme/themed-chunk-loader', 'lib/theme/themed-chunk-loader.ts'],
    ['@vilnacrm/crm-platform/ui/theme/types', 'types/theme/index.ts'],
    [
      '@vilnacrm/crm-platform/reliability/remote-load-error',
      'lib/reliability/remote-load-error.ts',
    ],
    [
      '@vilnacrm/crm-platform/runtime-config/remote-path-cases',
      'config/runtime-config/remote-path-cases.json',
    ],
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
    ['@vilnacrm/crm-platform/runtime-config/types', 'config/runtime-config/app-config-source.ts'],
    ['@vilnacrm/crm-platform/di/types', null],
    [
      '@vilnacrm/crm-platform/runtime-config/app-config',
      'config/runtime-config/app-config-source.ts',
    ],
    ['@vilnacrm/crm-platform/di', null],
    ['@vilnacrm/crm-platform/https-client/fetch-https-client', 'lib/https-client/tokens.ts'],
    ['@vilnacrm/crm-platform/resilience/tokens', 'lib/resilience/request-retry-service.ts'],
    ['@vilnacrm/crm-platform/error-reporting/boundary-error-reporter', 'error-reporting/index.ts'],
    [
      '@vilnacrm/crm-platform/security-events/security-event-signal',
      'lib/security-events/security-event-core.ts',
    ],
    ['@vilnacrm/crm-platform/locale/tokens', 'lib/locale-formatter/locale-formatter-core.ts'],
    ['@vilnacrm/crm-platform/observability/tokens', 'lib/observability/observability-core.ts'],
    [
      '@vilnacrm/crm-platform/observability/sentry-client',
      'lib/observability/observability-core.ts',
    ],
    ['@vilnacrm/crm-platform/hooks/use-page-title', null],
    ['@vilnacrm/crm-platform/reliability/types', 'lib/reliability/chunk-retry-loader.ts'],
    [
      '@vilnacrm/crm-platform/reliability/remote-load-error',
      'lib/reliability/chunk-retry-loader.ts',
    ],
    [
      '@vilnacrm/crm-platform/reliability/chunk-load-error-detector',
      'lib/reliability/chunk-retry-loader.ts',
    ],
    [
      '@vilnacrm/crm-platform/notifications/types',
      'features/notification-outlet/stores/use-notification-outlet-store.ts',
    ],
    ['@vilnacrm/crm-platform/hooks/use-async-list', null],
    ['@vilnacrm/crm-platform/routes/types', 'lib/routing/index.ts'],
    ['@vilnacrm/crm-platform/di/container', 'hooks/use-service.ts'],
    ['@vilnacrm/crm-platform/di/use-service', 'hooks/use-service.ts'],
  ])('never resolves %s as a subpath of a shorter key', (specifier, shorterTarget) => {
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;
    const aliases = reader.bundlerAliases(exportsMap);
    const own = exportsMap[`./${specifier.slice('@vilnacrm/crm-platform/'.length)}`];
    const expected = own === undefined ? undefined : `src/platform/${own.slice(2)}`;

    expect(resolveJest(mapper, specifier)).toBe(expected && `<rootDir>/${expected}`);
    expect(resolveBundler(aliases, specifier)).toBe(expected && join(root, expected));
    expect(expected).not.toBe(shorterTarget && `src/platform/${shorterTarget}`);
  });

  it('never resolves an api-errors subpath through the ./api-errors entry', () => {
    const mapper = jestConfig.moduleNameMapper as Record<string, string>;
    const aliases = reader.bundlerAliases(exportsMap);

    expect(resolveJest(mapper, '@vilnacrm/crm-platform/api-errors/api-error')).toBeUndefined();
    expect(resolveBundler(aliases, '@vilnacrm/crm-platform/api-errors/api-error')).toBeUndefined();
    expect(resolveJest(mapper, '@vilnacrm/crm-platform/api-errors/tokens')).not.toBe(
      '<rootDir>/src/platform/lib/api-errors/index.ts'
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
      `${join(root, 'src/platform/hooks/use-service.ts')}/container`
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

const globSource = (glob: string): string =>
  glob
    .replace(/[.+^$()|[\]\\]/g, '\\$&')
    .replace(/\{([^}]+)\}/g, (_match, options: string) => `(?:${options.split(',').join('|')})`)
    .replace(/\*\*\//g, '%GLOBSTAR%')
    .replace(/\*\*/g, '%ANY%')
    .replace(/\*/g, '[^/]*')
    .replace(/%GLOBSTAR%/g, '(?:.*/)?')
    .replace(/%ANY%/g, '.*');

const coverageGlobs = (jestConfig.collectCoverageFrom as string[]).map((pattern) => ({
  exclude: pattern.startsWith('!'),
  test: new RegExp(`^${globSource(pattern.replace(/^!?<rootDir>\//, ''))}$`),
}));

const counted = (file: string): boolean =>
  coverageGlobs.some(({ exclude, test }) => !exclude && test.test(file)) &&
  !coverageGlobs.some(({ exclude, test }) => exclude && test.test(file));

const STORY_2_10_MOVES: ReadonlyArray<readonly [string, string]> = [
  ['src/components/ui-button/', 'src/platform/components/ui-button/'],
  ['src/components/ui-live-status/', 'src/platform/components/ui-live-status/'],
  ['src/components/ui-link/', 'src/platform/components/ui-link/'],
  ['src/components/route-fallback/', 'src/platform/components/route-fallback/'],
  ['src/components/ui-breakpoints/', 'src/platform/components/ui-breakpoints/'],
  ['src/components/ui-typography/', 'src/platform/components/ui-typography/'],
  ['src/components/ui-container/', 'src/platform/components/ui-container/'],
  ['src/components/ui-color-theme/index.ts', 'src/platform/lib/theme/color-theme.ts'],
  ['src/components/render-with-theme.tsx', 'src/platform/components/render-with-theme.tsx'],
  [
    'src/components/error-boundary/ui-error-boundary.tsx',
    'src/platform/components/error-boundary/ui-error-boundary.tsx',
  ],
  [
    'src/components/error-boundary/error-fallback.tsx',
    'src/platform/components/error-boundary/error-fallback.tsx',
  ],
  ['src/components/error-boundary/styles.ts', 'src/platform/components/error-boundary/styles.ts'],
  [
    'src/components/types/error-boundary/index.ts',
    'src/platform/components/types/error-boundary/index.ts',
  ],
  [
    'src/components/ui-notification-outlet/index.tsx',
    'src/platform/features/notification-outlet/components/notification-outlet/index.tsx',
  ],
  [
    'src/hooks/use-notification-announcement.ts',
    'src/platform/features/notification-outlet/hooks/use-notification-announcement.ts',
  ],
  ['src/components/types/ui-app-shell/', 'src/platform/components/types/ui-app-shell/'],
  ['src/components/types/ui-sidebar/', 'src/platform/components/types/ui-sidebar/'],
  ['src/providers/mui-theme/', 'src/platform/lib/theme/'],
  ['src/components/types/providers/index.ts', 'src/platform/types/theme/providers.ts'],
  ['src/styles/types/colors.ts', 'src/platform/types/theme/colors.ts'],
  ['src/styles/theme.ts', 'src/platform/lib/theme/theme.ts'],
  ['src/styles/colors.ts', 'src/platform/lib/theme/colors.ts'],
  ['src/styles/focus-ring.ts', 'src/platform/lib/theme/focus-ring.ts'],
];

const filesUnder = (path: string): string[] =>
  path.endsWith('/')
    ? readdirSync(join(root, path), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1))
    : [path];

const movedPairs = (
  moves: ReadonlyArray<readonly [string, string]>
): ReadonlyArray<readonly [string, string]> =>
  moves.flatMap(([from, to]) =>
    filesUnder(to).map((file) => [`${from}${file.slice(to.length)}`, file] as const)
  );

const coverageLosses = (pairs: ReadonlyArray<readonly [string, string]>): string[] =>
  pairs
    .filter(([from, to]) => counted(from) && !counted(to))
    .map(([from, to]) => `${from} -> ${to} leaves coverage`);

const SPECIFIER = /(?:from\s+|import\s*\(\s*|import\s+)'([^']+)'/g;

const platformLeaks = (file: string, text: string): string[] =>
  [...text.matchAll(SPECIFIER)]
    .map(([, specifier = '']) => specifier)
    .filter(
      (specifier) =>
        specifier.startsWith('@/') ||
        (specifier.startsWith('.') &&
          !join('/', file, '..', specifier).startsWith('/src/platform/'))
    )
    .map((specifier) => `${file}: ${specifier}`);

const routePathMismatches = (
  platform: Readonly<Record<string, string>>,
  shell: Readonly<Record<string, string>>
): string[] =>
  Object.entries(platform)
    .filter(([key, path]) => shell[key] !== path)
    .map(([key, path]) => `${key}: ${path} differs from ${String(shell[key])}`);

const CARRIERS: ReadonlyArray<readonly [string, string]> = [
  ['src/platform/lib/theme/theme.ts', '../../types/theme/mui-augmentation'],
  ['src/platform/components/ui-button/theme.ts', '../../types/theme/mui-augmentation'],
  ['src/platform/components/types/ui-button/index.ts', '../../../types/theme/mui-augmentation'],
  ['src/platform/types/theme/index.ts', './mui-augmentation'],
];

const carrierErrors = (file: string, text: string, specifier: string): string[] =>
  text.split('\n').includes(`export type {} from '${specifier}';`)
    ? []
    : [`${file} does not carry export type {} from '${specifier}'`];

const CRM_TEST_HELPERS = [
  /^@\/i18n(?:\/localization\.json)?$/,
  /^@\/config\/dependency-injection-config$/,
  /^@tests\/builders$/,
  /\/create-locale-i18n$/,
  /\/render-with-providers$/,
  /\/create-settings-locale-i18n$/,
  /\/reset-client-stores$/,
  /\/test-i18n$/,
];

const crmHelperImports = (file: string, text: string): string[] =>
  [...text.matchAll(SPECIFIER)]
    .map(([, specifier = '']) => specifier)
    .filter((specifier) => CRM_TEST_HELPERS.some((helper) => helper.test(specifier)))
    .map((specifier) => `${file}: ${specifier}`);

describe('shell-shared UI seams and theme in the platform (Story 2.10)', () => {
  it('keeps every moved platform UI test off the crm i18n, DI and test helpers', () => {
    const tests = ['components', 'features/notification-outlet/components'].flatMap((folder) =>
      filesUnder(`tests/unit/platform/${folder}/`)
    );

    expect(tests).toContain(
      'tests/unit/platform/components/error-boundary/error-fallback.test.tsx'
    );
    expect(tests.flatMap((file) => crmHelperImports(file, readText(file)))).toEqual([]);
  });

  it.each([
    ["import localization from '@/i18n/localization.json';"],
    ["import i18n from '@/i18n';"],
    ["import createLocaleI18n from '../../../utils/create-locale-i18n';"],
    ["import renderWithProviders from '../../../utils/render-with-providers';"],
    ["import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';"],
    ["import { resetClientStores } from '@tests/utils/reset-client-stores';"],
    ["import testI18n from '@tests/i18n/test-i18n';"],
    ["import { buildToken } from '@tests/builders';"],
  ])('fails a moved test copy holding %s', (line) => {
    const file = 'tests/unit/platform/components/error-boundary/error-fallback.test.tsx';

    expect(crmHelperImports(file, `${line}\n${readText(file)}`)).toHaveLength(1);
  });

  it('serves twenty-three ./ui/* code keys, the Story 2.19 seams included', () => {
    const keys = Object.keys(new PlatformStagingAliasReader(root).exportsMap());

    expect(keys.filter((key) => key.startsWith('./ui/') && !key.endsWith('.json'))).toHaveLength(
      23
    );
    expect(keys).toEqual(expect.arrayContaining(['./ui/ui-footer', './ui/ui-shell-content']));
  });

  it('moves no file from counted to excluded by collectCoverageFrom', () => {
    const pairs = movedPairs(STORY_2_10_MOVES);

    expect(pairs.length).toBeGreaterThan(STORY_2_10_MOVES.length);
    expect(coverageLosses(pairs)).toEqual([]);
  });

  it('counts the moved colour and focus-ring modules and keeps theme.ts excluded', () => {
    expect(counted('src/styles/colors.ts')).toBe(false);
    expect(counted('src/platform/lib/theme/colors.ts')).toBe(true);
    expect(counted('src/platform/lib/theme/focus-ring.ts')).toBe(true);
    expect(counted('src/platform/lib/theme/theme.ts')).toBe(false);
    expect(counted('src/styles/theme.ts')).toBe(false);
    expect(counted('src/platform/components/types/error-boundary/index.ts')).toBe(false);
    expect(counted('src/platform/components/error-boundary/error-fallback.stories.tsx')).toBe(
      false
    );
    expect(counted('src/platform/components/error-boundary/error-fallback.tsx')).toBe(true);
  });

  it('flags a move into an excluded styles folder', () => {
    expect(
      coverageLosses([['src/hooks/use-thing.ts', 'src/platform/components/styles/use-thing.ts']])
    ).toEqual([
      'src/hooks/use-thing.ts -> src/platform/components/styles/use-thing.ts leaves coverage',
    ]);
  });

  it('keeps every error-boundary import inside the platform', () => {
    const files = filesUnder('src/platform/components/error-boundary/').filter((file) =>
      /\.tsx?$/.test(file)
    );

    expect(files).toContain('src/platform/components/error-boundary/error-fallback.tsx');
    expect(files.flatMap((file) => platformLeaks(file, readText(file)))).toEqual([]);
  });

  it.each([
    ["import RouteError from '../../../components/error-boundary/route-error';"],
    ["import ErrorPage from '@/components/error-page';"],
    ["import ROUTE_PATHS from '@/routes/route-paths';"],
  ])('fails an error-boundary copy holding %s', (line) => {
    const file = 'src/platform/components/error-boundary/error-fallback.tsx';

    expect(platformLeaks(file, `${line}\n${readText(file)}`)).toHaveLength(1);
  });

  it('pins the platform home path to the shell ROUTE_PATHS.home', async () => {
    const { default: platform } = await import('@/platform/lib/routing/platform-route-paths');
    const { default: shell } = await import('@/routes/route-paths');

    expect(platform.home).toBe('/');
    expect(routePathMismatches({ home: platform.home }, shell)).toEqual([]);
    expect(routePathMismatches({ home: '/start' }, shell)).toEqual(['home: /start differs from /']);
  });

  it('pins the platform signIn and settings links to USER_ROUTE_PATHS (Story 2.13)', async () => {
    const { default: platform } = await import('@/platform/lib/routing/platform-route-paths');
    const { default: shell } = await import('@/routes/route-paths');
    const { default: user } = await import('@/modules/user/lib/route-paths');

    expect(platform).toEqual({ home: '/', signIn: '/sign-in', settings: '/settings' });
    expect(routePathMismatches(platform, { ...shell, ...user })).toEqual([]);
    expect(routePathMismatches({ signIn: '/login' }, user)).toEqual([
      'signIn: /login differs from /sign-in',
    ]);
    expect(routePathMismatches({ settings: '/profile' }, user)).toEqual([
      'settings: /profile differs from /settings',
    ]);
  });

  it('retargets ./routes to the barrel that exports PLATFORM_ROUTE_PATHS (Story 2.13)', () => {
    const barrel = readText('src/platform/lib/routing/index.ts');

    expect(new PlatformStagingAliasReader(root).exportsMap()['./routes']).toBe(
      './lib/routing/index.ts'
    );
    expect(barrel).toContain(
      "export { default as PLATFORM_ROUTE_PATHS } from './platform-route-paths';"
    );
    expect(barrel).toContain("export type * from '../../types/routing/navigation-state';");
    expect(barrel).toContain("export type * from '../../types/routing/protected-outlet-context';");
  });

  it('serves the platform session store, hooks and types (Stories 2.14, 2.15, 2.20)', () => {
    const exportsMap = new PlatformStagingAliasReader(root).exportsMap();
    const sessionKeys = Object.keys(exportsMap).filter((key) => key.startsWith('./session'));

    expect(Object.fromEntries(sessionKeys.map((key) => [key, exportsMap[key]]))).toEqual({
      './session': './features/session/stores/session-store.ts',
      './session/use-session-token': './features/session/hooks/use-session-token.ts',
      './session/types': './features/session/types/index.ts',
      './session/use-session-refresh': './features/session/hooks/use-session-refresh.ts',
      './session/use-sign-out': './features/session/hooks/use-sign-out.ts',
      './session/use-session-redirect-state':
        './features/session/hooks/use-session-redirect-state.ts',
      './session/sandbox-demo-restore-source':
        './features/session/utils/sandbox-demo-restore-source.ts',
    });
    expect(readText('src/platform/features/session/types/index.ts')).toMatch(/^export type \{/m);
    expect(readText('src/platform/features/session/types/index.ts')).not.toMatch(
      /^export (?!type)/m
    );
  });

  it('keeps the shell route types out of src/routes/types (Story 2.13)', () => {
    expect(readdirSync(join(root, 'src/routes/types')).sort()).toEqual(['protected-layout.ts']);
  });

  it('imports the platform route paths relatively from ErrorFallback', () => {
    expect(readText('src/platform/components/error-boundary/error-fallback.tsx')).toContain(
      "import PLATFORM_ROUTE_PATHS from '../../lib/routing/platform-route-paths';"
    );
  });

  it('replaces the hand-written MUI augmentation .d.ts with a platform type file', () => {
    expect(() => readText('src/styles/mui-augmentation.d.ts')).toThrow(/ENOENT/);
    expect(readText('src/platform/types/theme/mui-augmentation.ts')).toContain(
      "declare module '@mui/material/Button' {"
    );
  });

  it.each(CARRIERS)('%s carries the augmentation with export type {}', (file, specifier) => {
    expect(carrierErrors(file, readText(file), specifier)).toEqual([]);
  });

  it.each([
    ['lacks the line', (): string => ''],
    ['holds it as import type {}', (line: string): string => line.replace('export', 'import')],
    [
      'holds it as a bare side-effect import',
      (line: string): string => line.replace('export type {} from ', 'import '),
    ],
  ])('fails a carrier copy that %s', (_name, rewrite) => {
    CARRIERS.forEach(([file, specifier]) => {
      const line = `export type {} from '${specifier}';`;
      const copy = readText(file).replace(line, rewrite(line));

      expect(carrierErrors(file, copy, specifier)).toEqual([
        `${file} does not carry export type {} from '${specifier}'`,
      ]);
    });
  });
});

const STORY_2_22_KEYS: PlatformExportMap = {
  './reliability/remote-load-error': './lib/reliability/remote-load-error.ts',
  './runtime-config/remote-path-cases': './config/runtime-config/remote-path-cases.json',
  './ui/error-boundary/i18n/*.json': './components/error-boundary/i18n/*.json',
  './ui/route-fallback/i18n/*.json': './components/route-fallback/i18n/*.json',
  './ui/ui-footer/i18n/*.json': './components/ui-footer/i18n/*.json',
};

const CATALOG_LOCALES = ['en', 'uk'];

const leafKeys = (value: unknown, prefix = ''): string[] =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, child]) =>
        leafKeys(child, prefix ? `${prefix}.${key}` : key)
      )
    : [prefix];

const parseObject = (path: string): unknown => {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : null;
};

const catalogErrors = (folder: string, key: string, target: string): string[] => {
  const [head = ''] = relative(target).split('*');
  const catalogs = CATALOG_LOCALES.map((locale) =>
    parseObject(join(folder, 'src/platform', `${head}${locale}.json`))
  );
  if (catalogs.some((catalog) => catalog === null)) {
    return [`${key}: a catalog is not a JSON object`];
  }
  const [en = [], uk = []] = catalogs.map((catalog) => leafKeys(catalog).sort());
  return isDeepStrictEqual(en, uk) ? [] : [`${key}: en and uk key sets differ`];
};

const exportTargetErrors = (folder: string, exportsMap: PlatformExportMap): string[] =>
  Object.entries(exportsMap).flatMap(([key, target]) => {
    const stars = key.split('*').length - 1;
    if (stars > 1) return [`${key}: holds ${stars} * where a pattern key may hold one`];
    if (stars === 1) return catalogErrors(folder, key, target);
    return existsSync(join(folder, 'src/platform', relative(target)))
      ? []
      : [`${key}: ${target} does not exist`];
  });

const catalogFixture = (files: Readonly<Record<string, string>>): string => {
  const folder = mkdtempSync(join(tmpdir(), 'platform-exports-'));
  Object.entries(files).forEach(([file, text]) => {
    mkdirSync(join(folder, 'src/platform', file, '..'), { recursive: true });
    writeFileSync(join(folder, 'src/platform', file), text);
  });
  return folder;
};

describe('the platform halves of federation (Story 2.22)', () => {
  const reader = new PlatformStagingAliasReader(root);
  const exportsMap = reader.exportsMap();

  it('serves the code key, the remote-path table and the three platform catalogs', () => {
    expect(exportsMap).toEqual(expect.objectContaining(STORY_2_22_KEYS));
  });

  it('resolves every exports target to a file, each catalog to equal en and uk keys', () => {
    expect(exportTargetErrors(root, exportsMap)).toEqual([]);
  });

  it('fails a copy whose key holds two *, naming the key', () => {
    const folder = catalogFixture({ 'ui/ui-footer/i18n/en.json': '{}' });

    expect(exportTargetErrors(folder, { './ui/*/i18n/*.json': './ui/*/i18n/*.json' })).toEqual([
      './ui/*/i18n/*.json: holds 2 * where a pattern key may hold one',
    ]);
  });

  it('fails a copy whose catalogs disagree, or whose target is missing', () => {
    const folder = catalogFixture({
      'ui/ui-footer/i18n/en.json': '{"footer":{"privacy":"Privacy","extra":"x"}}',
      'ui/ui-footer/i18n/uk.json': '{"footer":{"privacy":"Конфіденційність"}}',
      'ui/route-fallback/i18n/en.json': '[]',
      'ui/route-fallback/i18n/uk.json': '{}',
    });

    expect(
      exportTargetErrors(folder, {
        './ui/ui-footer/i18n/*.json': './ui/ui-footer/i18n/*.json',
        './ui/route-fallback/i18n/*.json': './ui/route-fallback/i18n/*.json',
        './reliability/remote-load-error': './reliability/remote-load-error.ts',
      })
    ).toEqual([
      './ui/ui-footer/i18n/*.json: en and uk key sets differ',
      './ui/route-fallback/i18n/*.json: a catalog is not a JSON object',
      './reliability/remote-load-error: ./reliability/remote-load-error.ts does not exist',
    ]);
  });

  it.each(['error-boundary', 'route-fallback', 'ui-footer'])(
    'expands the %s catalog key to its en and uk files for jest and the bundlers',
    (seam) => {
      const mapper = jestConfig.moduleNameMapper as Record<string, string>;
      const aliases = reader.bundlerAliases(exportsMap);
      const { paths } = JSON.parse(readText('tsconfig.paths.json')).compilerOptions as {
        readonly paths: Record<string, string[]>;
      };
      const key = `${PLATFORM_SPECIFIER}/ui/${seam}/i18n/*.json`;

      expect(paths[key]).toEqual([`./src/platform/components/${seam}/i18n/*.json`]);
      CATALOG_LOCALES.forEach((locale) => {
        const specifier = `${PLATFORM_SPECIFIER}/ui/${seam}/i18n/${locale}.json`;
        const file = `src/platform/components/${seam}/i18n/${locale}.json`;

        expect(resolveJest(mapper, specifier)).toBe(`<rootDir>/${file}`);
        expect(aliases[`${specifier}$`]).toBe(join(root, file));
      });
    }
  );
});

const moduleShape = JSON.parse(readText('config/module-shape.json')) as {
  readonly module: { readonly allowedFolders: readonly string[] };
  readonly feature: { readonly allowedFolders: readonly string[] };
};
const AREA_LAYERS = ['config', 'lib', 'utils', 'features'];
const LAYER_AREAS = ['config', 'hooks'];
const KEPT_AREA_NAMES = ['ui', 'locale', 'routes', 'notifications'];
const KEY_SEGMENT = /^[a-z0-9-]+$/;

const childFolders = (path: string): string[] =>
  existsSync(join(root, path))
    ? readdirSync(join(root, path), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];

const platformAreas = (): ReadonlySet<string> =>
  new Set([
    ...AREA_LAYERS.flatMap((layer) => childFolders(`src/platform/${layer}`)),
    ...LAYER_AREAS,
    ...KEPT_AREA_NAMES,
  ]);

const memberError = (key: string, area: string, member: readonly string[]): string | null => {
  const typesAt = member.indexOf('types');
  const lastAt = member.length - 1;
  if (typesAt !== -1 && (typesAt !== lastAt || typesAt > (area === 'ui' ? 1 : 0))) {
    return `${key}: a type key is ./<area>/types`;
  }
  const bad = member.find(
    (segment, at) => !KEY_SEGMENT.test(segment) && !(at === lastAt && segment === '*.json')
  );
  return bad === undefined ? null : `${key}: ${bad} is not a member segment`;
};

const keyFormErrors = (keys: readonly string[], areas: ReadonlySet<string>): string[] =>
  keys.flatMap((key) => {
    const [prefix, area = '', ...member] = key.split('/');
    const error =
      prefix === '.' && areas.has(area)
        ? memberError(key, area, member)
        : `${key}: ${area} is not a platform area`;
    return error === null ? [] : [error];
  });

const targetShapeErrors = (targets: readonly string[]): string[] =>
  targets.flatMap((target) => {
    const [prefix, first = '', , layer = ''] = target.split('/');
    if (prefix !== '.' || !moduleShape.module.allowedFolders.includes(first)) {
      return [`${target}: ${first} is not a module-allowed folder`];
    }
    return first === 'features' && !moduleShape.feature.allowedFolders.includes(layer)
      ? [`${target}: ${layer} is not a feature-allowed folder`]
      : [];
  });

const TABLE_HEADING = /^### `([^`]+)`$/;
const TABLE_ROW = /^\| `(\.\/[^`]+)`\s*\| `([^`]+)`\s*\|$/;

const readmeTable = (text: string): Record<string, string> => {
  let folder = '';
  const rows: [string, string][] = [];
  text.split('\n').forEach((line) => {
    folder = TABLE_HEADING.exec(line)?.[1] ?? folder;
    const row = TABLE_ROW.exec(line);
    if (row?.[1] !== undefined && row[2] !== undefined) rows.push([row[1], `./${folder}${row[2]}`]);
  });
  return Object.fromEntries(rows);
};

const readmeTableErrors = (text: string, exportsMap: PlatformExportMap): string[] => {
  const table = readmeTable(text);
  const keys = [...new Set([...Object.keys(exportsMap), ...Object.keys(table)])].sort();
  return keys.flatMap((key) => {
    if (table[key] === exportsMap[key]) return [];
    if (table[key] === undefined) return [`${key} has no README row`];
    return exportsMap[key] === undefined
      ? [`${key} is in the README but not an exports key`]
      : [`${key}: the README names ${table[key]}, the exports map ${exportsMap[key]}`];
  });
};

describe('the platform module shape (Story 2.23)', () => {
  const exportsMap = new PlatformStagingAliasReader(root).exportsMap();
  const readme = readText('src/platform/README.md');

  it('names every key ./<area> or ./<area>/<member>, with one ./<area>/types per area', () => {
    expect(keyFormErrors(Object.keys(exportsMap), platformAreas())).toEqual([]);
  });

  it.each([
    ['./types/x', './types/x: types is not a platform area'],
    ['./error/x', './error/x: error is not a platform area'],
    ['./session/types/x', './session/types/x: a type key is ./<area>/types'],
    ['./session/X', './session/X: X is not a member segment'],
  ])('fails the key %s (must-fail)', (key, error) => {
    expect(keyFormErrors([key], platformAreas())).toEqual([error]);
  });

  it('points every target into a module-allowed folder and a feature-allowed layer', () => {
    expect(targetShapeErrors(Object.values(exportsMap))).toEqual([]);
  });

  it.each([
    ['./misc/x.ts', './misc/x.ts: misc is not a module-allowed folder'],
    [
      './features/session/misc/x.ts',
      './features/session/misc/x.ts: misc is not a feature-allowed folder',
    ],
  ])('fails the target %s (must-fail)', (target, error) => {
    expect(targetShapeErrors([target])).toEqual([error]);
  });

  it('keeps the README key table equal to the exports map', () => {
    expect(Object.keys(readmeTable(readme))).toHaveLength(Object.keys(exportsMap).length);
    expect(readmeTableErrors(readme, exportsMap)).toEqual([]);
  });

  it('fails a README table that lacks a key, adds one or names another target (must-fail)', () => {
    const lacking = readme.replace(/^\| `\.\/session` .*\n/m, '');
    const extra = `${readme}\n### \`hooks/\`\n\n| \`./hooks/use-x\` | \`use-x.ts\` |\n`;
    const moved = readme.replace('| `./session/use-sign-out` ', '| `./session/use-sign-in` ');

    expect(readmeTableErrors(lacking, exportsMap)).toEqual(['./session has no README row']);
    expect(readmeTableErrors(extra, exportsMap)).toEqual([
      './hooks/use-x is in the README but not an exports key',
    ]);
    expect(readmeTableErrors(moved, exportsMap)).toEqual([
      './session/use-sign-in is in the README but not an exports key',
      './session/use-sign-out has no README row',
    ]);
  });
});
