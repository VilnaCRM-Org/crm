import fs from 'fs';
import os from 'os';
import path from 'path';

import publicBarrelFindings from '@tests/utils/platform-barrel-scan';
import {
  clone,
  escapeRegex,
  INTERNAL_REGEX,
  overlayFindings,
} from '@tests/utils/platform-module-overlay-findings';
import {
  loadCrm,
  loadOverlay,
  requiredInclude,
  SELF,
  TOOLKIT,
} from '@tests/utils/platform-module-overlay-snapshot';
import type { OverlaySnapshot, StringMap } from '@tests/utils/platform-module-overlay-snapshot';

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
    ['a local re-export', "import { Probe } from './probe-service';\nexport { Probe };\n"],
    ['a renamed local re-export', "import { Probe as P } from './probe-service';\nexport { P };\n"],
    ['a default re-export', "import Probe from './probe-service';\nexport default Probe;\n"],
    ['a re-export after comments', "/* api */\n// barrel\nexport * from './probe-service';\n"],
    ['an aliased re-export', "export * from '@/platform/lib/probe/probe-service';\n"],
  ])('flags %s of an @injectable() class', (_name, barrel) => {
    expect(
      scan({
        'lib/probe/index.ts': barrel,
        'lib/probe/probe-service.ts': SERVICE,
        'lib/probe/inner/index.ts': "export { Probe } from '../probe-service';\n",
      })
    ).toEqual([FINDING]);
  });

  it('fails on a re-export source it cannot resolve, naming the barrel', () => {
    expect(() => scan({ 'lib/probe/index.ts': "export * from './missing';\n" })).toThrow(
      'Unresolved re-export source ./missing in lib/probe/index.ts'
    );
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

describe('the crm tsconfig include read by the overlay drift check', () => {
  it('fails a root tsconfig with no include instead of comparing against nothing', () => {
    expect(() => requiredInclude({})).toThrow('tsconfig.json declares no include');
    expect(requiredInclude({ include: ['src'] })).toEqual(['src']);
  });
});
