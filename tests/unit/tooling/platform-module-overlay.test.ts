import fs from 'fs';
import os from 'os';
import path from 'path';

import {
  loadCrm,
  loadOverlay,
  repoRoot,
  SELF,
  TOOLKIT,
} from '@tests/utils/platform-module-overlay-snapshot';
import type {
  CrmSnapshot,
  DiPathsSnapshot,
  ModuleShape,
  OverlaySnapshot,
  PackageManifest,
  StringMap,
  TsConfig,
} from '@tests/utils/platform-module-overlay-snapshot';

const { overlay: OVERLAY_FILES, kept: KEPT_CONFIGS } = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'platform-module-overlay-files.json'), 'utf-8')
) as { overlay: string[]; kept: string[] };

const REQUIRED_OVERLAY_FILES = [...OVERLAY_FILES, ...KEPT_CONFIGS];

const INTERNAL_REGEX = "'import/internal-regex': '^@(?:/|stories/|vilnacrm/platform-module/)'";

const REQUIRED_TEXT: Record<string, string[]> = {
  'eslint.config.mjs': [
    INTERNAL_REGEX,
    "import diCollaboratorPaths from './config/di-collaborator-paths.js';",
    "import diCollaboratorRules from './config/di-collaborator-policy.js';",
    "import typedBoundaryPolicy from './config/typed-boundary-policy.js';",
    "file: 'src/components/ui-breakpoints/index.ts'",
    "file: 'src/components/ui-container/index.tsx'",
    "file: 'src/components/ui-typography/index.tsx'",
    "files: ['src/config/env/**/*.ts'],",
    "files: ['src/lib/locale-formatter/**/*.ts'],",
    '...routerConstructionSelectors,',
    "'compat/compat': 'error',",
    "'react-hooks/exhaustive-deps': 'error',",
  ],
  'jest.config.ts': [
    'new SourceExportAliasReader(process.cwd())',
    '...platformModuleNameMapper,',
    "'^@tests/(.*)$': '<rootDir>/tests/$1',",
    "'^@/platform/(.*)$': '<rootDir>/src/$1',",
    'branches: 100,',
    'functions: 100,',
    'lines: 100,',
    'statements: 100,',
  ],
  'jest.setup.ts': ['installConsoleGate();'],
  'tests/integration/setup.ts': ['installConsoleGate();'],
  'tests/mutation/setup.ts': ['installConsoleGate();'],
  'stryker.config.mjs': [
    'thresholds: { high: 100, low: 100, break: 100 }',
    "checkers: ['typescript']",
    'disableTypeChecks: false,',
    'enableFindRelatedTests: true,',
    "tsconfigFile: 'tsconfig.stryker.json',",
    "configFile: 'jest.mutation.config.ts',",
  ],
};

const STORYBOOK_TEXT: Record<string, string[]> = {
  '.storybook/main.ts': [
    "new SourceExportAliasReader(path.resolve(import.meta.dirname, '..'))",
    '...platformAliases,',
    "path.resolve(import.meta.dirname, 'svg-url-loader.cjs')",
  ],
  '.storybook/preview.ts': [
    'ThemeProvider',
    'CssBaseline',
    'I18nextProvider',
    "import { customViewports, initialViewport } from './viewports';",
    'viewport: { options: customViewports }',
    'viewport: initialViewport',
  ],
};

const FORBIDDEN_STORYBOOK_TEXT = ["'@auth'", "'@stories'", "'@':", "from '@/", '../src/i18n'];

const FORBIDDEN_TEXT: Record<string, string[]> = {
  'eslint.config.mjs': [
    'src/platform/',
    "'src/modules/",
    "'src/routes/",
    'eslint-plugin-playwright',
    'tests/apollo-server',
  ],
  'jest.config.ts': [
    "'^@/(.*)$'",
    "'^@auth",
    "'^@stories/",
    'apollo-server',
    'localization-generator',
    'ui-toolkit/**',
    'src/index.tsx',
    'shell-logo',
  ],
};

const FAMILY_TOOLS = [
  'jest',
  'jest-environment-jsdom',
  'ts-jest',
  '@types/jest',
  'jsdom',
  '@types/jsdom',
  'jest-fail-on-console',
  'jest-axe',
  '@types/jest-axe',
  '@testing-library/react',
  '@testing-library/dom',
  '@testing-library/jest-dom',
  '@testing-library/user-event',
  'msw',
  '@faker-js/faker',
  '@babel/core',
  '@babel/preset-env',
  '@stryker-mutator/core',
  '@stryker-mutator/jest-runner',
  '@stryker-mutator/typescript-checker',
  'eslint',
  '@eslint/js',
  '@eslint/eslintrc',
  '@typescript-eslint/parser',
  '@typescript-eslint/eslint-plugin',
  'globals',
  'browserslist',
  'eslint-config-prettier',
  'eslint-import-resolver-typescript',
  'eslint-plugin-compat',
  'eslint-plugin-eslint-comments',
  'eslint-plugin-import',
  'eslint-plugin-jest',
  'eslint-plugin-jest-dom',
  'eslint-plugin-jsx-a11y',
  'eslint-plugin-no-unsanitized',
  'eslint-plugin-react',
  'eslint-plugin-react-hooks',
  'eslint-plugin-security',
  'eslint-plugin-sonarjs',
  'eslint-plugin-storybook',
  'eslint-plugin-testing-library',
  'typescript',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@microsoft/api-extractor',
  'dependency-cruiser',
  'jscpd',
  'markdownlint-cli',
  'prettier',
  'storybook',
  '@storybook/react-webpack5',
  '@storybook/addon-docs',
  '@storybook/addon-links',
  'babel-loader',
  '@babel/preset-react',
  '@babel/preset-typescript',
  '@babel/plugin-proposal-decorators',
  'babel-plugin-transform-typescript-metadata',
  '@svgr/webpack',
  'license-checker-rseidelsohn',
  'spdx-satisfies',
  '@commitlint/cli',
  '@commitlint/config-conventional',
  'husky',
  'bats',
];

const FORBIDDEN_ALIASES = ['@/*', '@', '@auth', '@auth/*', '@stories/*', `${SELF}/*`];

const BUILD_OPTIONS: Record<string, unknown> = {
  noEmit: false,
  allowImportingTsExtensions: false,
  emitDecoratorMetadata: true,
  declaration: true,
  rootDir: 'src',
  outDir: 'dist',
  incremental: false,
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const sortedKeys = (map: StringMap | undefined): string[] => Object.keys(map ?? {}).sort();

const manifestFindings = (manifest: PackageManifest, crm: CrmSnapshot): string[] => {
  const findings: string[] = [];
  if (manifest.name !== SELF) findings.push(`name is ${String(manifest.name)}`);
  if (manifest.version !== '0.1.0') findings.push(`version is ${String(manifest.version)}`);
  if (manifest.license !== 'CC0-1.0') findings.push(`license is ${String(manifest.license)}`);
  if ('private' in manifest) findings.push('declares private');
  if ('type' in manifest) findings.push('declares type');
  if ('dependencies' in manifest) findings.push('declares dependencies');
  const keys = sortedKeys(manifest.exports);
  const expected = sortedKeys(crm.platformExports);
  expected
    .filter((key) => !keys.includes(key))
    .forEach((key) => findings.push(`exports lacks key ${key}`));
  keys
    .filter((key) => !expected.includes(key))
    .forEach((key) => findings.push(`exports has extra key ${key}`));
  return findings;
};

const rebasedSourceMap = (platformExports: StringMap): StringMap =>
  Object.fromEntries(
    Object.entries(platformExports).map(([key, target]) => [key, `./src/${target.slice(2)}`])
  );

const sourceMapFindings = (sourceExports: StringMap, crm: CrmSnapshot): string[] => {
  const expected = rebasedSourceMap(crm.platformExports);
  const keys = new Set([...Object.keys(expected), ...Object.keys(sourceExports)]);
  return Array.from(keys)
    .filter((key) => sourceExports[key] !== expected[key])
    .map((key) => `source-exports ${key} is ${String(sourceExports[key])}`);
};

const expectedAliases = (sourceExports: StringMap, extras: StringMap): StringMap => ({
  ...Object.fromEntries(
    Object.entries(sourceExports).map(([key, target]) => [`${SELF}${key.slice(1)}`, target])
  ),
  ...extras,
});

const aliasFindings = (
  label: string,
  aliases: StringMap,
  sourceExports: StringMap,
  extras: StringMap
): string[] => {
  const expected = expectedAliases(sourceExports, extras);
  const forbidden = FORBIDDEN_ALIASES.filter((alias) => alias in aliases).map(
    (alias) => `${label} declares forbidden alias ${alias}`
  );
  const keys = new Set([...Object.keys(expected), ...Object.keys(aliases)]);
  const drift = Array.from(keys)
    .filter((key) => !FORBIDDEN_ALIASES.includes(key) && aliases[key] !== expected[key])
    .map((key) => `${label} alias ${key} is ${String(aliases[key])}`);
  return [...forbidden, ...drift];
};

const tsconfigPathAliases = (tsconfigPaths: TsConfig): StringMap => {
  const paths = (tsconfigPaths.compilerOptions?.paths ?? {}) as Record<string, string[]>;
  return Object.fromEntries(
    Object.entries(paths).map(([key, targets]) => [key, targets.join(',')])
  );
};

const climbs = (entries: unknown): boolean => JSON.stringify(entries ?? []).includes('..');

const ownTsconfigFindings = ({ tsconfig }: OverlaySnapshot): string[] => [
  ...(tsconfig.extends === './tsconfig.paths.json' ? [] : ['tsconfig does not extend paths']),
  ...('paths' in (tsconfig.compilerOptions ?? {}) ? ['tsconfig declares paths'] : []),
  ...(tsconfig.compilerOptions?.importHelpers === false ? [] : ['importHelpers is not false']),
];

const treeFindings = ({ tsconfig, tsconfigPaths }: OverlaySnapshot): string[] =>
  [
    { label: 'tsconfig', config: tsconfig },
    { label: 'tsconfig.paths', config: tsconfigPaths },
  ]
    .filter(({ config }) =>
      [config.include, config.compilerOptions?.paths, config.compilerOptions?.typeRoots].some(
        climbs
      )
    )
    .map(({ label }) => `${label} reaches outside the tree`);

const CRM_ONLY_INCLUDES = ['docker/**/*', 'lighthouse/**/*'];

const includeFindings = ({ tsconfig }: OverlaySnapshot, crmInclude: readonly string[]): string[] =>
  crmInclude
    .filter((entry) => !CRM_ONLY_INCLUDES.includes(entry))
    .filter((entry) => !(tsconfig.include ?? []).includes(entry))
    .map((entry) => `tsconfig include lacks ${entry}, which crm type-checks`);

const ambientFindings = ({ tsconfig, tsconfigBuild }: OverlaySnapshot): string[] =>
  [
    { label: 'tsconfig', config: tsconfig },
    { label: 'tsconfig.build', config: tsconfigBuild },
  ]
    .filter(({ config }) => !(config.include ?? []).includes('.ambient/**/*'))
    .map(({ label }) => `${label} include lacks .ambient/**/*`);

const buildFindings = ({ tsconfigBuild }: OverlaySnapshot): string[] => {
  const build = tsconfigBuild.compilerOptions ?? {};
  return [
    ...Object.entries(BUILD_OPTIONS)
      .filter(([option, value]) => build[option] !== value)
      .map(([option]) => `tsconfig.build ${option} is ${String(build[option])}`),
    ...(JSON.stringify(build.types) === JSON.stringify(['node'])
      ? []
      : ['tsconfig.build types is not [node]']),
    ...(tsconfigBuild.extends === './tsconfig.json' ? [] : ['tsconfig.build extends drift']),
  ];
};

const tsconfigFindings = (overlay: OverlaySnapshot): string[] => [
  ...ownTsconfigFindings(overlay),
  ...treeFindings(overlay),
  ...ambientFindings(overlay),
  ...buildFindings(overlay),
];

const moduleShapeFindings = (overlay: ModuleShape, crm: ModuleShape): string[] => {
  const withoutPlatform = (shape: ModuleShape): string =>
    JSON.stringify(Object.entries(shape).filter(([section]) => section !== 'platform'));
  const findings: string[] = [];
  if (withoutPlatform(overlay) !== withoutPlatform(crm)) {
    findings.push('module-shape differs from crm outside the platform block');
  }
  const expected = {
    root: 'src',
    testsRoots: ['tests/unit/platform', 'tests/integration/platform'],
  };
  if (JSON.stringify(overlay.platform) !== JSON.stringify(expected)) {
    findings.push('module-shape platform block is not rooted at src');
  }
  return findings;
};

const devDependencyFindings = (manifest: PackageManifest, crm: CrmSnapshot): string[] => {
  const crmRanges: StringMap = {
    ...crm.manifest.dependencies,
    ...crm.manifest.devDependencies,
  };
  const dev = manifest.devDependencies ?? {};
  const peers = manifest.peerDependencies ?? {};
  const drift = Object.entries(dev)
    .filter(([name, range]) => crmRanges[name] !== range)
    .map(([name, range]) => `devDependency ${name}@${range} is not crm's range`);
  const missingTools = FAMILY_TOOLS.filter((tool) => !(tool in dev)).map(
    (tool) => `family tool ${tool} is not a devDependency`
  );
  const peerRows = crm.platformImports.flatMap((name) => [
    ...(name in dev ? [] : [`platform import ${name} is not a devDependency`]),
    ...(name in peers ? [] : [`platform import ${name} is not a peerDependency`]),
  ]);
  const peerRanges = Object.entries(peers)
    .filter(([name, range]) =>
      name === TOOLKIT ? range !== `^${crm.toolkitVersion}` : range !== crmRanges[name]
    )
    .map(([name, range]) => `peerDependency ${name}@${range} drifts`);
  return [...drift, ...missingTools, ...peerRows, ...peerRanges];
};

const fileFindings = (overlay: OverlaySnapshot): string[] =>
  REQUIRED_OVERLAY_FILES.filter((file) => !overlay.files.includes(file)).map(
    (file) => `overlay file ${file} is missing or empty`
  );

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const expectedJestAliases = (sourceExports: StringMap): StringMap =>
  Object.fromEntries(
    Object.entries(sourceExports).map(([key, target]) => [
      `^${escapeRegex(`${SELF}${key.slice(1)}`).replace('\\*', '(.*)')}$`,
      `<rootDir>/${target.slice(2).replaceAll('*', '$1')}`,
    ])
  );

const jestAliasFindings = (overlay: OverlaySnapshot): string[] => {
  const expected = expectedJestAliases(overlay.sourceExports);
  const keys = new Set([...Object.keys(expected), ...Object.keys(overlay.jestAliases)]);
  return Array.from(keys)
    .filter((key) => overlay.jestAliases[key] !== expected[key])
    .map((key) => `jest alias ${key} is ${String(overlay.jestAliases[key])}`);
};

const expectedStorybookAliases = (sourceExports: StringMap): StringMap =>
  Object.fromEntries(
    Object.entries(sourceExports).flatMap(([key, target]) => {
      if (!key.includes('*')) {
        return [[`${SELF}${key.slice(1)}$`, target]];
      }
      const [targetPrefix = '', targetSuffix = ''] = target.split('*');
      const [keyPrefix = '', keySuffix = ''] = key.split('*');
      const folder = path.join(repoRoot, 'src/platform', targetPrefix.slice('./src/'.length));
      return fs
        .readdirSync(folder)
        .filter((file) => file.endsWith(targetSuffix))
        .map((file) => {
          const stem = file.slice(0, file.length - targetSuffix.length);
          return [`${SELF}${keyPrefix.slice(1)}${stem}${keySuffix}$`, `${targetPrefix}${file}`];
        });
    })
  );

const storybookFindings = (overlay: OverlaySnapshot): string[] => {
  const expected = expectedStorybookAliases(overlay.sourceExports);
  const keys = new Set([...Object.keys(expected), ...Object.keys(overlay.storybookAliases)]);
  const drift = Array.from(keys)
    .filter((key) => overlay.storybookAliases[key] !== expected[key])
    .map((key) => `storybook alias ${key} is ${String(overlay.storybookAliases[key])}`);
  const required = Object.entries(STORYBOOK_TEXT).flatMap(([file, needles]) =>
    needles
      .filter((needle) => !(overlay.texts[file] ?? '').includes(needle))
      .map((needle) => `${file} lacks ${needle}`)
  );
  const forbidden = Object.keys(STORYBOOK_TEXT).flatMap((file) =>
    FORBIDDEN_STORYBOOK_TEXT.filter((needle) => (overlay.texts[file] ?? '').includes(needle)).map(
      (needle) => `${file} reaches crm through ${needle}`
    )
  );
  return [...drift, ...required, ...forbidden];
};

const keptConfigFindings = (overlay: OverlaySnapshot): string[] =>
  KEPT_CONFIGS.filter((file) => !overlay.keepList.includes(file)).map(
    (file) => `keep.list lacks ${file}`
  );

const PLATFORM_ROOT = path.join(repoRoot, 'src/platform');

const INJECTABLE_DECORATOR = /(^|[^\w$.])@injectable\s*\(/;

const filesUnder = (root: string, dir = ''): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(root, child) : [child];
  });

const resolveRelative = (root: string, from: string, specifier: string): string | undefined =>
  ['.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((extension) => path.posix.join(path.posix.dirname(from), specifier) + extension)
    .find((candidate) => fs.existsSync(path.join(root, candidate)));

const valueReExportSources = (root: string, barrel: string): string[] =>
  fs
    .readFileSync(path.join(root, barrel), 'utf-8')
    .replace(/\s+/g, ' ')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.startsWith('export ') && !statement.startsWith('export type '))
    .map((statement) => /from ['"](\.[^'"]+)['"]/.exec(statement)?.[1] ?? '')
    .filter(Boolean)
    .map((specifier) => resolveRelative(root, barrel, specifier))
    .filter((source): source is string => source !== undefined);

const exposesInjectable = (root: string, file: string, seen = new Set<string>()): boolean => {
  if (seen.has(file)) return false;
  seen.add(file);
  return (
    INJECTABLE_DECORATOR.test(fs.readFileSync(path.join(root, file), 'utf-8')) ||
    valueReExportSources(root, file).some((source) => exposesInjectable(root, source, seen))
  );
};

const publicBarrelFindings = (patterns: string[], platformRoot: string): string[] => {
  const matchers = patterns.map((pattern) => new RegExp(pattern));
  const barrels = filesUnder(platformRoot).filter((file) =>
    matchers.some((matcher) => matcher.test(`src/${file}`))
  );
  return [
    ...(barrels.length === 0 ? ['di-collaborator-paths public-barrels admits no barrel'] : []),
    ...barrels
      .filter((barrel) => exposesInjectable(platformRoot, barrel))
      .map(
        (barrel) =>
          `di-collaborator-paths public-barrels admits src/${barrel}, ` +
          'which re-exports an @injectable() class'
      ),
  ];
};

const diPathFindings = (diPaths: DiPathsSnapshot): string[] => [
  ...publicBarrelFindings(diPaths.publicBarrels, PLATFORM_ROOT),
  ...(diPaths.globs.length === 0 ? ['di-collaborator-paths scopes no logic source'] : []),
  ...diPaths.globs
    .filter((glob) => !glob.startsWith('src/') || glob.startsWith('src/platform/'))
    .map((glob) => `di-collaborator-paths glob ${glob} is not a platform-module path`),
  ...diPaths.files
    .filter((file) => !fs.existsSync(path.join(repoRoot, 'src/platform', file.slice(4))))
    .map((file) => `di-collaborator-paths exempts ${file}, which the platform lacks`),
  ...['src/platform/', 'src/modules/', '@auth', 'src/services/']
    .filter((needle) => diPaths.sources.includes(needle))
    .map((needle) => `di-collaborator-paths keeps crm-only ${needle}`),
];

const browserslistFindings = (manifest: PackageManifest, crm: CrmSnapshot): string[] =>
  JSON.stringify(manifest.browserslist) === JSON.stringify(crm.manifest.browserslist)
    ? []
    : ["browserslist differs from crm's"];

const textFindings = (texts: StringMap): string[] => [
  ...Object.entries(REQUIRED_TEXT).flatMap(([file, needles]) =>
    needles
      .filter((needle) => !(texts[file] ?? '').includes(needle))
      .map((needle) => `${file} lacks ${needle}`)
  ),
  ...Object.entries(FORBIDDEN_TEXT).flatMap(([file, needles]) =>
    needles
      .filter((needle) => (texts[file] ?? '').includes(needle))
      .map((needle) => `${file} keeps crm-only ${needle}`)
  ),
];

const overlayFindings = (overlay: OverlaySnapshot, crm: CrmSnapshot): string[] => [
  ...manifestFindings(overlay.manifest, crm),
  ...sourceMapFindings(overlay.sourceExports, crm),
  ...aliasFindings(
    'tsconfig.paths',
    tsconfigPathAliases(overlay.tsconfigPaths),
    overlay.sourceExports,
    { '@tests/*': './tests/*', '@/platform/*': './src/*' }
  ),
  ...tsconfigFindings(overlay),
  ...includeFindings(overlay, crm.tsconfigInclude),
  ...moduleShapeFindings(overlay.moduleShape, crm.moduleShape),
  ...devDependencyFindings(overlay.manifest, crm),
  ...fileFindings(overlay),
  ...jestAliasFindings(overlay),
  ...textFindings(overlay.texts),
  ...storybookFindings(overlay),
  ...keptConfigFindings(overlay),
  ...diPathFindings(overlay.diPaths),
  ...browserslistFindings(overlay.manifest, crm),
];

const REMOVE = Symbol('remove');

interface EditRow {
  label: string;
  at: string[];
  value: unknown;
  finding: string;
}

const edited = (snapshot: OverlaySnapshot, row: EditRow): OverlaySnapshot => {
  const copy = clone(snapshot);
  const parent = row.at
    .slice(0, -1)
    .reduce<Record<string, unknown>>(
      (node, key) => node[key] as Record<string, unknown>,
      copy as unknown as Record<string, unknown>
    );
  const leaf = row.at[row.at.length - 1] ?? '';
  if (row.value === REMOVE) {
    delete parent[leaf];
  } else {
    parent[leaf] = row.value;
  }
  return copy;
};

describe('the platform-module overlay manifest and configs', () => {
  const crm = loadCrm();
  const overlay = loadOverlay();
  const toolkitUrl = crm.manifest.dependencies?.[TOOLKIT] ?? '';
  const without = (file: string): string[] => overlay.files.filter((entry) => entry !== file);
  const PATHS = ['tsconfigPaths', 'compilerOptions', 'paths'];
  const BUILD = ['tsconfigBuild', 'compilerOptions'];
  const textOf = (file: string): string => overlay.texts[file] ?? '';
  const apiErrorsJestKey = `^${escapeRegex(`${SELF}/api-errors`)}$`;

  it('reads a non-empty platform export map and platform import set', () => {
    expect(Object.keys(crm.platformExports).length).toBeGreaterThan(90);
    expect(crm.platformImports).toEqual(
      expect.arrayContaining(['react', 'tsyringe', '@mui/material', TOOLKIT])
    );
    expect(crm.toolkitVersion).toBe('0.8.0');
  });

  it('holds the overlay to the platform manifest, crm and the G4 settings', () => {
    expect(overlayFindings(overlay, crm)).toEqual([]);
  });

  it('peers the toolkit at the caret of the installed version and installs it from the URL', () => {
    expect(overlay.manifest.peerDependencies?.[TOOLKIT]).toBe('^0.8.0');
    expect(overlay.manifest.devDependencies?.[TOOLKIT]).toBe(toolkitUrl);
    expect(toolkitUrl).toMatch(/^https:\/\//);
  });

  const rows: EditRow[] = [
    {
      label: 'a dependencies entry',
      at: ['manifest', 'dependencies'],
      value: { react: '19.3.1' },
      finding: 'declares dependencies',
    },
    {
      label: 'a missing exports key',
      at: ['manifest', 'exports', './api-errors'],
      value: REMOVE,
      finding: 'exports lacks key ./api-errors',
    },
    {
      label: 'an extra exports key',
      at: ['manifest', 'exports', './extra'],
      value: './dist/extra.js',
      finding: 'exports has extra key ./extra',
    },
    {
      label: 'a source-map target left at ./src/platform/',
      at: ['sourceExports', './api-errors'],
      value: './src/platform/lib/api-errors/index.ts',
      finding: 'source-exports ./api-errors is ./src/platform/lib/api-errors/index.ts',
    },
    {
      label: 'a missing alias key',
      at: [...PATHS, `${SELF}/api-errors`],
      value: REMOVE,
      finding: `tsconfig.paths alias ${SELF}/api-errors is undefined`,
    },
    {
      label: 'a wildcard platform alias',
      at: [...PATHS, `${SELF}/*`],
      value: ['./src/*'],
      finding: `tsconfig.paths declares forbidden alias ${SELF}/*`,
    },
    {
      label: 'an @/* alias',
      at: [...PATHS, '@/*'],
      value: ['./src/*'],
      finding: 'tsconfig.paths declares forbidden alias @/*',
    },
    {
      label: 'an @auth alias',
      at: [...PATHS, '@auth'],
      value: ['./src/auth'],
      finding: 'tsconfig.paths declares forbidden alias @auth',
    },
    {
      label: 'an @stories/* alias',
      at: [...PATHS, '@stories/*'],
      value: ['./.storybook/*'],
      finding: 'tsconfig.paths declares forbidden alias @stories/*',
    },
    {
      label: 'a type field',
      at: ['manifest', 'type'],
      value: 'module',
      finding: 'declares type',
    },
    {
      label: 'importHelpers true',
      at: ['tsconfig', 'compilerOptions', 'importHelpers'],
      value: true,
      finding: 'importHelpers is not false',
    },
    {
      label: 'allowImportingTsExtensions true in the build config',
      at: [...BUILD, 'allowImportingTsExtensions'],
      value: true,
      finding: 'tsconfig.build allowImportingTsExtensions is true',
    },
    {
      label: 'a build config without emitDecoratorMetadata',
      at: [...BUILD, 'emitDecoratorMetadata'],
      value: REMOVE,
      finding: 'tsconfig.build emitDecoratorMetadata is undefined',
    },
    {
      label: 'a build rootDir other than src',
      at: [...BUILD, 'rootDir'],
      value: '.',
      finding: 'tsconfig.build rootDir is .',
    },
    {
      label: 'a tsconfig that does not extend the paths file',
      at: ['tsconfig', 'extends'],
      value: REMOVE,
      finding: 'tsconfig does not extend paths',
    },
    {
      label: 'a tsconfig that declares paths itself',
      at: ['tsconfig', 'compilerOptions', 'paths'],
      value: { '@tests/*': ['./tests/*'] },
      finding: 'tsconfig declares paths',
    },
    {
      label: 'a tsconfig include without .ambient',
      at: ['tsconfig', 'include'],
      value: ['src/**/*'],
      finding: 'tsconfig include lacks .ambient/**/*',
    },
    {
      label: 'a tsconfig include without the scripts tree crm type-checks',
      at: ['tsconfig', 'include'],
      value: (overlay.tsconfig.include ?? []).filter((entry) => entry !== 'scripts/**/*'),
      finding: 'tsconfig include lacks scripts/**/*, which crm type-checks',
    },
    {
      label: 'a build include without .ambient',
      at: ['tsconfigBuild', 'include'],
      value: ['src/**/*'],
      finding: 'tsconfig.build include lacks .ambient/**/*',
    },
    {
      label: 'a tsconfig include that climbs out of the tree',
      at: ['tsconfig', 'include'],
      value: [...(overlay.tsconfig.include ?? []), '../crm/src/**/*'],
      finding: 'tsconfig reaches outside the tree',
    },
    {
      label: 'a paths entry that climbs out of the tree',
      at: [...PATHS, '@tests/*'],
      value: ['../crm/tests/*'],
      finding: 'tsconfig.paths reaches outside the tree',
    },
    {
      label: 'a module-shape platform block left at src/platform',
      at: ['moduleShape', 'platform'],
      value: crm.moduleShape.platform,
      finding: 'module-shape platform block is not rooted at src',
    },
    {
      label: 'a module-shape that differs from crm outside the platform block',
      at: ['moduleShape', 'locales'],
      value: ['en'],
      finding: 'module-shape differs from crm outside the platform block',
    },
    {
      label: 'a drifted range',
      at: ['manifest', 'devDependencies', 'jest'],
      value: '^29.0.0',
      finding: "devDependency jest@^29.0.0 is not crm's range",
    },
    {
      label: 'a tool crm does not declare',
      at: ['manifest', 'devDependencies', 'esbuild'],
      value: '^0.25.0',
      finding: "devDependency esbuild@^0.25.0 is not crm's range",
    },
    {
      label: 'a family tool removed',
      at: ['manifest', 'devDependencies', '@stryker-mutator/typescript-checker'],
      value: REMOVE,
      finding: 'family tool @stryker-mutator/typescript-checker is not a devDependency',
    },
    {
      label: 'a peer removed',
      at: ['manifest', 'peerDependencies', 'tsyringe'],
      value: REMOVE,
      finding: 'platform import tsyringe is not a peerDependency',
    },
    {
      label: 'a toolkit devDependency at a semver range',
      at: ['manifest', 'devDependencies', TOOLKIT],
      value: '^0.8.0',
      finding: `devDependency ${TOOLKIT}@^0.8.0 is not crm's range`,
    },
    {
      label: 'a toolkit peer at the URL',
      at: ['manifest', 'peerDependencies', TOOLKIT],
      value: toolkitUrl,
      finding: `peerDependency ${TOOLKIT}@${toolkitUrl} drifts`,
    },
    {
      label: 'a missing tsconfig.paths.json',
      at: ['files'],
      value: without('tsconfig.paths.json'),
      finding: 'overlay file tsconfig.paths.json is missing or empty',
    },
    {
      label: 'a missing svg declaration',
      at: ['files'],
      value: without('.ambient/svg.d.ts'),
      finding: 'overlay file .ambient/svg.d.ts is missing or empty',
    },
    {
      label: 'a missing stryker.config.mjs',
      at: ['files'],
      value: without('stryker.config.mjs'),
      finding: 'overlay file stryker.config.mjs is missing or empty',
    },
    {
      label: 'a jest config alias with a missing key',
      at: ['jestAliases', apiErrorsJestKey],
      value: REMOVE,
      finding: `jest alias ${apiErrorsJestKey} is undefined`,
    },
    {
      label: 'a jest config that does not read the source map',
      at: ['texts', 'jest.config.ts'],
      value: textOf('jest.config.ts').replace('...platformModuleNameMapper,', ''),
      finding: 'jest.config.ts lacks ...platformModuleNameMapper,',
    },
    {
      label: 'a jest config that keeps the crm @/* alias',
      at: ['texts', 'jest.config.ts'],
      value: `${textOf('jest.config.ts')}\n'^@/(.*)$'`,
      finding: "jest.config.ts keeps crm-only '^@/(.*)$'",
    },
    {
      label: 'a lowered coverage threshold',
      at: ['texts', 'jest.config.ts'],
      value: textOf('jest.config.ts').replace('branches: 100,', 'branches: 90,'),
      finding: 'jest.config.ts lacks branches: 100,',
    },
    {
      label: 'a lowered mutation break',
      at: ['texts', 'stryker.config.mjs'],
      value: textOf('stryker.config.mjs').replace('break: 100', 'break: 90'),
      finding: 'stryker.config.mjs lacks thresholds: { high: 100, low: 100, break: 100 }',
    },
    {
      label: 'type checks disabled in the mutation run',
      at: ['texts', 'stryker.config.mjs'],
      value: textOf('stryker.config.mjs').replace(
        'disableTypeChecks: false,',
        'disableTypeChecks: true,'
      ),
      finding: 'stryker.config.mjs lacks disableTypeChecks: false,',
    },
    {
      label: 'a unit setup without the console gate',
      at: ['texts', 'jest.setup.ts'],
      value: textOf('jest.setup.ts').replace('installConsoleGate();', ''),
      finding: 'jest.setup.ts lacks installConsoleGate();',
    },
    {
      label: 'a missing svg url loader',
      at: ['files'],
      value: without('.storybook/svg-url-loader.cjs'),
      finding: 'overlay file .storybook/svg-url-loader.cjs is missing or empty',
    },
    {
      label: 'a storybook alias with a missing key',
      at: ['storybookAliases', `${SELF}/api-errors$`],
      value: REMOVE,
      finding: `storybook alias ${SELF}/api-errors$ is undefined`,
    },
    {
      label: 'a storybook config that keeps the crm @ alias',
      at: ['texts', '.storybook/main.ts'],
      value: `${textOf('.storybook/main.ts')}\n'@': path.resolve('src'),`,
      finding: ".storybook/main.ts reaches crm through '@':",
    },
    {
      label: 'a storybook config that does not load the svg url loader',
      at: ['texts', '.storybook/main.ts'],
      value: textOf('.storybook/main.ts').replace("'svg-url-loader.cjs'", "'missing.cjs'"),
      finding: ".storybook/main.ts lacks path.resolve(import.meta.dirname, 'svg-url-loader.cjs')",
    },
    {
      label: 'a preview without the theme provider',
      at: ['texts', '.storybook/preview.ts'],
      value: textOf('.storybook/preview.ts').replaceAll('ThemeProvider', 'Fragment'),
      finding: '.storybook/preview.ts lacks ThemeProvider',
    },
    {
      label: 'a preview without the breakpoint viewports the stories select',
      at: ['texts', '.storybook/preview.ts'],
      value: textOf('.storybook/preview.ts').replace('viewport: { options: customViewports }', ''),
      finding: '.storybook/preview.ts lacks viewport: { options: customViewports }',
    },
    {
      label: 'a keep.list that drops the shared viewport map',
      at: ['keepList'],
      value: overlay.keepList.filter((entry) => entry !== '.storybook/viewports.ts'),
      finding: 'keep.list lacks .storybook/viewports.ts',
    },
    {
      label: 'a keep.list that drops the jscpd config',
      at: ['keepList'],
      value: overlay.keepList.filter((entry) => entry !== '.jscpd.json'),
      finding: 'keep.list lacks .jscpd.json',
    },
    {
      label: 'a keep.list that drops the lint config the patch applies to',
      at: ['keepList'],
      value: overlay.keepList.filter((entry) => entry !== 'eslint.config.mjs'),
      finding: 'keep.list lacks eslint.config.mjs',
    },
    {
      label: 'a browserslist that drifts from crm',
      at: ['manifest', 'browserslist'],
      value: { production: ['defaults'] },
      finding: "browserslist differs from crm's",
    },
    {
      label: 'a lint config that keeps a staging path',
      at: ['texts', 'eslint.config.mjs'],
      value: `${textOf('eslint.config.mjs')}\n'src/platform/lib'`,
      finding: 'eslint.config.mjs keeps crm-only src/platform/',
    },
    {
      label: 'a lint config without the toolkit seam at its platform-module path',
      at: ['texts', 'eslint.config.mjs'],
      value: textOf('eslint.config.mjs').replace(
        "file: 'src/components/ui-container/index.tsx'",
        "file: 'src/platform/components/ui-container/index.tsx'"
      ),
      finding: "eslint.config.mjs lacks file: 'src/components/ui-container/index.tsx'",
    },
    {
      label: 'a lint config with a different internal-regex',
      at: ['texts', 'eslint.config.mjs'],
      value: textOf('eslint.config.mjs').replace('|vilnacrm/platform-module/)', ')'),
      finding: `eslint.config.mjs lacks ${INTERNAL_REGEX}`,
    },
    {
      label: 'a DI paths glob left at the staging folder',
      at: ['diPaths', 'globs'],
      value: ['src/platform/lib/api-errors/**/*.ts'],
      finding:
        'di-collaborator-paths glob src/platform/lib/api-errors/**/*.ts ' +
        'is not a platform-module path',
    },
    {
      label: 'a DI paths render-path file the platform lacks',
      at: ['diPaths', 'files'],
      value: ['src/features/auth/stores/auth-store-selectors.ts'],
      finding:
        'di-collaborator-paths exempts src/features/auth/stores/auth-store-selectors.ts, ' +
        'which the platform lacks',
    },
    {
      label: 'DI paths that keep a user-module path',
      at: ['diPaths', 'sources'],
      value: "'src/modules/user/lib/apollo/**/*.ts'",
      finding: 'di-collaborator-paths keeps crm-only src/modules/',
    },
    {
      label: 'DI paths that allowlist the error-handling infra barrel',
      at: ['diPaths', 'publicBarrels'],
      value: ['^src/lib/(?:api-errors|error-handling|error-reporting)/index[.]ts$'],
      finding:
        'di-collaborator-paths public-barrels admits src/lib/error-handling/index.ts, ' +
        'which re-exports an @injectable() class',
    },
    {
      label: 'DI paths whose public barrels match no platform file',
      at: ['diPaths', 'publicBarrels'],
      value: ['^src/lib/no-such-area/index[.]ts$'],
      finding: 'di-collaborator-paths public-barrels admits no barrel',
    },
  ];

  it.each(rows)('fails $label', (row) => {
    expect(overlayFindings(edited(overlay, row), crm)).toContain(row.finding);
  });

  it('allowlists only the api-errors barrel among the platform barrels', () => {
    expect(overlay.diPaths.publicBarrels).toEqual(['^src/lib/api-errors/index[.]ts$']);
  });
});

describe('the platform-module public-barrel purity scan', () => {
  const write = (root: string, file: string, text: string): void => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };

  const scan = (files: StringMap): string[] => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-barrels-'));
    try {
      Object.entries(files).forEach(([file, text]) => write(root, file, text));
      return publicBarrelFindings(['^src/lib/[^/]+/index[.]ts$'], root);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  };

  const SERVICE = "import { injectable } from 'tsyringe';\n@injectable()\nexport class Probe {}\n";
  const FINDING =
    'di-collaborator-paths public-barrels admits src/lib/probe/index.ts, ' +
    'which re-exports an @injectable() class';

  it.each([
    ['a star re-export', "export * from './probe-service';\n"],
    ['a multi-line named re-export', "export {\n  Probe,\n} from './probe-service';\n"],
    ['a re-export through a nested barrel', "export * from './inner';\n"],
  ])('flags %s of an @injectable() class', (_name, barrel) => {
    expect(
      scan({
        'lib/probe/index.ts': barrel,
        'lib/probe/probe-service.ts': SERVICE,
        'lib/probe/inner/index.ts': "export { Probe } from '../probe-service';\n",
      })
    ).toEqual([FINDING]);
  });

  it('leaves a type-only re-export and a data barrel alone', () => {
    expect(
      scan({
        'lib/probe/index.ts':
          "export type * from './probe-service';\nexport { ProbeCodes } from './probe-codes';\n",
        'lib/probe/probe-service.ts': SERVICE,
        'lib/probe/probe-codes.ts': "export const ProbeCodes = { A: 'a' } as const;\n",
      })
    ).toEqual([]);
  });
});
