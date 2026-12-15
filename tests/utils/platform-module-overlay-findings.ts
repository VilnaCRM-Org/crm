import fs from 'fs';
import path from 'path';

import publicBarrelFindings from './platform-barrel-scan';
import { repoRoot, SELF, TOOLKIT } from './platform-module-overlay-snapshot';
import type {
  CrmSnapshot,
  DiPathsSnapshot,
  ModuleShape,
  OverlaySnapshot,
  PackageManifest,
  StringMap,
  TsConfig,
} from './platform-module-overlay-snapshot';

const { overlay: OVERLAY_FILES, kept: KEPT_CONFIGS } = JSON.parse(
  fs.readFileSync(
    path.join(repoRoot, 'tests/unit/tooling/platform-module-overlay-files.json'),
    'utf-8'
  )
) as { overlay: string[]; kept: string[] };

const REQUIRED_OVERLAY_FILES = [...OVERLAY_FILES, ...KEPT_CONFIGS];

export const INTERNAL_REGEX =
  "'import/internal-regex': '^@(?:/|stories/|vilnacrm/platform-module/)'";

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

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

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

export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

export const overlayFindings = (overlay: OverlaySnapshot, crm: CrmSnapshot): string[] => [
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
