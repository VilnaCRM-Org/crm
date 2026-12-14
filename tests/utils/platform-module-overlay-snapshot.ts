import { spawnSync } from 'child_process';
import fs from 'fs';
import { builtinModules } from 'module';
import os from 'os';
import path from 'path';

import {
  SOURCE_EXPORTS_FILE,
  SourceExportAliasReader,
} from '@scripts/platform-module/overlay/scripts/source-export-aliases';

export type StringMap = Record<string, string>;

export interface PackageManifest {
  name?: string;
  version?: string;
  license?: string;
  private?: boolean;
  type?: string;
  exports?: StringMap;
  browserslist?: Record<string, string[]>;
  dependencies?: StringMap;
  devDependencies?: StringMap;
  peerDependencies?: StringMap;
}

export interface TsConfig {
  extends?: string;
  compilerOptions?: Record<string, unknown>;
  include?: string[];
}

export interface ModuleShape {
  [section: string]: unknown;
  platform?: { root: string; testsRoots: string[] };
}

export interface OverlaySnapshot {
  manifest: PackageManifest;
  sourceExports: StringMap;
  tsconfig: TsConfig;
  tsconfigPaths: TsConfig;
  tsconfigBuild: TsConfig;
  moduleShape: ModuleShape;
  files: string[];
  texts: StringMap;
  jestAliases: StringMap;
  storybookAliases: StringMap;
  keepList: string[];
  diPaths: DiPathsSnapshot;
}

export interface DiPathsSnapshot {
  globs: string[];
  files: string[];
  sources: string;
  publicBarrels: string[];
}

export interface CrmSnapshot {
  platformExports: StringMap;
  manifest: PackageManifest;
  moduleShape: ModuleShape;
  toolkitVersion: string;
  platformImports: string[];
  tsconfigInclude: string[];
}

export const repoRoot = path.resolve(__dirname, '..', '..');
const overlayRoot = path.join(repoRoot, 'scripts/platform-module/overlay');
const bootstrapScript = path.join(repoRoot, 'scripts/platform-module/bootstrap.sh');
const keepListFile = path.join(repoRoot, 'scripts/platform-module/keep.list');
export const SELF = '@vilnacrm/platform-module';
export const TOOLKIT = '@vilnacrm/ui-toolkit';

const TEXT_FILES = [
  'eslint.config.mjs',
  '.storybook/main.ts',
  '.storybook/preview.ts',
  'jest.config.ts',
  'jest.setup.ts',
  'tests/integration/setup.ts',
  'tests/mutation/setup.ts',
  'stryker.config.mjs',
];

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf-8')) as T;

export const requiredInclude = ({ include }: TsConfig): string[] => {
  if (include === undefined) throw new Error('tsconfig.json declares no include');
  return include;
};

const listFiles = (dir: string, base = dir): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full)];
  });

const packageName = (specifier: string): string =>
  specifier
    .split('/')
    .slice(0, specifier.startsWith('@') ? 2 : 1)
    .join('/');

const isBuiltin = (name: string): boolean =>
  name.startsWith('node:') || builtinModules.includes(name);

const LOCAL_PREFIXES = ['.', '@/', '@tests/', `${SELF}/`];

const isLocal = (specifier: string): boolean =>
  specifier === SELF || LOCAL_PREFIXES.some((prefix) => specifier.startsWith(prefix));

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;

const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const STORY_FILE = /\.stories\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

export const platformRuntimeImports = (root = path.join(repoRoot, 'src/platform')): string[] => {
  const names = listFiles(root)
    .filter((file) => SOURCE_FILE.test(file) && !STORY_FILE.test(file))
    .flatMap((file) =>
      Array.from(fs.readFileSync(path.join(root, file), 'utf-8').matchAll(SPECIFIER), (match) =>
        String(match[1])
      )
    )
    .filter((specifier) => !isLocal(specifier))
    .map(packageName)
    .filter((name) => !isBuiltin(name));
  return Array.from(new Set(names)).sort();
};

const extractedRoot = (): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-overlay-'));
  fs.mkdirSync(path.join(root, 'config'));
  fs.copyFileSync(
    path.join(overlayRoot, SOURCE_EXPORTS_FILE),
    path.join(root, SOURCE_EXPORTS_FILE)
  );
  fs.symlinkSync(path.join(repoRoot, 'src/platform'), path.join(root, 'src'));
  return root;
};

const storybookAliasesOf = (root: string): StringMap => {
  const reader = new SourceExportAliasReader(root);
  try {
    return Object.fromEntries(
      Object.entries(reader.bundlerAliases(reader.sourceExports())).map(([key, target]) => [
        key,
        `./${path.relative(root, target)}`,
      ])
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

const loadDiPaths = (): DiPathsSnapshot => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-di-paths-'));
  try {
    fs.copyFileSync(
      path.join(repoRoot, 'config/di-collaborator-policy.js'),
      path.join(root, 'di-collaborator-policy.js')
    );
    fs.copyFileSync(
      path.join(overlayRoot, 'config/di-collaborator-paths.js'),
      path.join(root, 'di-collaborator-paths.js')
    );
    const rules = require(path.join(root, 'di-collaborator-policy.js')) as {
      withPaths: (paths: unknown) => { LOGIC_SOURCE_GLOBS: string[]; exemptGlobs: () => string[] };
    };
    const paths = require(path.join(root, 'di-collaborator-paths.js')) as {
      EXEMPT_RENDER_PATH_FILES: Array<{ path: string }>;
      ALLOWED_TARGET_LOCATIONS: Record<string, { path: string | string[] }>;
    };
    const joined = rules.withPaths(paths);
    return {
      globs: joined.LOGIC_SOURCE_GLOBS,
      files: paths.EXEMPT_RENDER_PATH_FILES.map((file) => file.path),
      sources: fs.readFileSync(path.join(root, 'di-collaborator-paths.js'), 'utf-8'),
      publicBarrels: [paths.ALLOWED_TARGET_LOCATIONS['public-barrels']?.path ?? []].flat(),
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

const materializedOverlay = (): string => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-materialized-'));
  const run = spawnSync('sh', [bootstrapScript, '--materialize-overlay', repoRoot, out], {
    encoding: 'utf8',
  });
  if (run.status !== 0) {
    throw new Error(`the overlay does not materialize: ${run.stderr}`);
  }
  return out;
};

const readKeepList = (): string[] =>
  fs.readFileSync(keepListFile, 'utf-8').split('\n').filter(Boolean);

const nonEmptyFiles = (root: string, files: string[]): string[] =>
  files.filter((file) => {
    const full = path.join(root, file);
    return fs.existsSync(full) && fs.statSync(full).isFile() && fs.statSync(full).size > 0;
  });

const textIn = (materialized: string, file: string): string => {
  const own = path.join(materialized, file);
  return fs.readFileSync(fs.existsSync(own) ? own : path.join(repoRoot, file), 'utf-8');
};

const loadOverlayFrom = (materialized: string, keepList: string[]): OverlaySnapshot => ({
  manifest: readJson<PackageManifest>(path.join(overlayRoot, 'package.json')),
  sourceExports: readJson<StringMap>(path.join(overlayRoot, SOURCE_EXPORTS_FILE)),
  tsconfig: readJson<TsConfig>(path.join(overlayRoot, 'tsconfig.json')),
  tsconfigPaths: readJson<TsConfig>(path.join(overlayRoot, 'tsconfig.paths.json')),
  tsconfigBuild: readJson<TsConfig>(path.join(overlayRoot, 'tsconfig.build.json')),
  moduleShape: readJson<ModuleShape>(path.join(overlayRoot, 'config/module-shape.json')),
  files: [
    ...nonEmptyFiles(materialized, listFiles(materialized)),
    ...nonEmptyFiles(repoRoot, keepList),
  ],
  texts: Object.fromEntries(TEXT_FILES.map((file) => [file, textIn(materialized, file)])),
  storybookAliases: storybookAliasesOf(extractedRoot()),
  diPaths: loadDiPaths(),
  keepList,
  jestAliases: new SourceExportAliasReader(overlayRoot).jestModuleNameMapper(
    readJson<StringMap>(path.join(overlayRoot, SOURCE_EXPORTS_FILE))
  ),
});

export const loadOverlay = (): OverlaySnapshot => {
  const materialized = materializedOverlay();
  try {
    return loadOverlayFrom(materialized, readKeepList());
  } finally {
    fs.rmSync(materialized, { recursive: true, force: true });
  }
};

export const loadCrm = (): CrmSnapshot => ({
  platformExports:
    readJson<PackageManifest>(path.join(repoRoot, 'src/platform/package.json')).exports ?? {},
  manifest: readJson<PackageManifest>(path.join(repoRoot, 'package.json')),
  moduleShape: readJson<ModuleShape>(path.join(repoRoot, 'config/module-shape.json')),
  toolkitVersion:
    readJson<PackageManifest>(path.join(repoRoot, 'node_modules', TOOLKIT, 'package.json'))
      .version ?? '',
  platformImports: platformRuntimeImports(),
  tsconfigInclude: requiredInclude(readJson<TsConfig>(path.join(repoRoot, 'tsconfig.json'))),
});
