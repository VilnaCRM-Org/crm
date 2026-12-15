import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');
const MODULE_ROOT = 'src/modules/user';
const GENERATED_CONTRACT = 'src/api/generated';
const SOURCE_FILE = /\.(?:ts|tsx|js|jsx)$/;
const SPECIFIER = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;

type SourceTree = Readonly<Record<string, string>>;

interface CensusLists {
  readonly shellImporters: readonly string[];
  readonly moduleShellTargets: readonly string[];
}

const SHELL_IMPORTERS_OF_THE_MODULE = [
  'src/config/dependency-injection-config.ts',
  'src/routes/registry.ts',
];

const SHELL_PATHS_THE_MODULE_IMPORTS: readonly string[] = [];

const walk = (path: string): string[] =>
  readdirSync(join(root, path), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(`${path}/${entry.name}`) : [`${path}/${entry.name}`]
  );

const realTree = (): SourceTree =>
  Object.fromEntries(
    walk('src')
      .filter((file) => SOURCE_FILE.test(file))
      .map((file) => [file, readFileSync(join(root, file), 'utf8')])
  );

const resolveSpecifier = (file: string, specifier: string): string | null => {
  if (specifier.startsWith('@/')) {
    return `src/${specifier.slice(2)}`;
  }
  if (specifier === '@auth' || specifier.startsWith('@auth/')) {
    return `${MODULE_ROOT}/features/auth${specifier.slice('@auth'.length)}`;
  }
  return specifier.startsWith('.') ? normalize(join(dirname(file), specifier)) : null;
};

const inModule = (path: string): boolean =>
  path === MODULE_ROOT || path.startsWith(`${MODULE_ROOT}/`);

const isShell = (path: string): boolean =>
  !inModule(path) && !path.startsWith(`${GENERATED_CONTRACT}/`);

const edges = (tree: SourceTree): Array<readonly [string, string]> =>
  Object.entries(tree).flatMap(([file, text]) =>
    [...text.matchAll(SPECIFIER)].flatMap(([, specifier = '']) => {
      const target = resolveSpecifier(file, specifier);
      return target === null ? [] : [[file, target] as const];
    })
  );

const census = (tree: SourceTree): CensusLists => {
  const all = edges(tree);
  const unique = (values: string[]): string[] => [...new Set(values)].sort();

  return {
    shellImporters: unique(
      all.filter(([file, target]) => !inModule(file) && inModule(target)).map(([file]) => file)
    ),
    moduleShellTargets: unique(
      all.filter(([file, target]) => inModule(file) && isShell(target)).map(([, t]) => t)
    ),
  };
};

const drift = (label: string, found: readonly string[], listed: readonly string[]): string[] => [
  ...found.filter((entry) => !listed.includes(entry)).map((entry) => `${label} unlisted: ${entry}`),
  ...listed.filter((entry) => !found.includes(entry)).map((entry) => `${label} stale: ${entry}`),
];

const censusErrors = (tree: SourceTree, lists: CensusLists): string[] => {
  const found = census(tree);

  return [
    ...drift('shell importer', found.shellImporters, lists.shellImporters),
    ...drift('module import', found.moduleShellTargets, lists.moduleShellTargets),
  ];
};

const LISTS: CensusLists = {
  shellImporters: SHELL_IMPORTERS_OF_THE_MODULE,
  moduleShellTargets: SHELL_PATHS_THE_MODULE_IMPORTS,
};

describe('module boundary census (issue #419, KPI-3, KPI-4)', () => {
  it('matches the real tree exactly', () => {
    expect(censusErrors(realTree(), LISTS)).toEqual([]);
  });

  it('finds no shell path the user module imports (KPI-3, Story 2.21)', () => {
    expect(SHELL_PATHS_THE_MODULE_IMPORTS).toEqual([]);
  });

  it('counts two shell files that import the user module (FR-7, Story 2.20)', () => {
    expect(SHELL_IMPORTERS_OF_THE_MODULE).toHaveLength(2);
  });

  describe('on fixture inputs', () => {
    const fixtureLists: CensusLists = {
      shellImporters: ['src/routes/registry.ts'],
      moduleShellTargets: ['src/config/env'],
    };
    const cleanTree: SourceTree = {
      'src/routes/registry.ts': "import userRoutes from '@/modules/user/features/auth/routes';\n",
      'src/modules/user/features/auth/routes/index.ts':
        "import env from '@/config/env';\nimport Local from './local';\n",
      'src/modules/user/features/auth/routes/local.ts': 'export default 1;\n',
    };

    it('passes a tree that matches its lists', () => {
      expect(censusErrors(cleanTree, fixtureLists)).toEqual([]);
    });

    it('fails a shell file that imports the module and is not listed', () => {
      const tree = {
        ...cleanTree,
        'src/components/ui-probe/index.tsx': "import { Thing } from '../../modules/user';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'shell importer unlisted: src/components/ui-probe/index.tsx',
      ]);
    });

    it('fails a listed shell importer that no longer imports the module', () => {
      const tree = { ...cleanTree, 'src/routes/registry.ts': 'export default [];\n' };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'shell importer stale: src/routes/registry.ts',
      ]);
    });

    it('fails a module import of an unlisted shell path', () => {
      const tree = {
        ...cleanTree,
        'src/modules/user/store/probe.ts': "export { default } from '@/services/observability';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'module import unlisted: src/services/observability',
      ]);
    });

    it('does not count the generated user-service contract as a shell path (FR-6)', () => {
      const tree = {
        ...cleanTree,
        'src/modules/user/store/probe.ts': "import type { User } from '@/api/generated/graphql';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([]);
    });

    it('fails a listed shell path the module no longer imports', () => {
      const tree = {
        ...cleanTree,
        'src/modules/user/features/auth/routes/index.ts': "import Local from './local';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual(['module import stale: src/config/env']);
    });

    it('fails a shell file that imports the module user-service URL helper (Story 2.12)', () => {
      const tree = {
        ...cleanTree,
        'src/routes/probe.ts':
          "import Url from '@/modules/user/lib/user-service/user-service-api-url';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'shell importer unlisted: src/routes/probe.ts',
      ]);
    });

    it('reads the @auth alias as the module and leaves the platform out', () => {
      const tree = {
        ...cleanTree,
        'src/routes/probe.ts': "import type { X } from '@auth/types/x';\n",
        'src/modules/user/store/probe.ts':
          "import { ApiError } from '@vilnacrm/platform-module/api-errors';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'shell importer unlisted: src/routes/probe.ts',
      ]);
    });
  });
});

type PlatformExports = Readonly<Record<string, string>>;

const PLATFORM_KEY = '@vilnacrm/platform-module/';
const TYPE_BARREL = /\/types\/index\.ts$/;

const stemOf = (path: string): string =>
  path.replace(/\.(?:tsx?|jsx?)$/, '').replace(/\/index$/, '');

const keyTargetOf = (exportsMap: PlatformExports, key: string): string | null => {
  const target = exportsMap[key];
  return target === undefined ? null : `src/platform/${target.slice(2)}`;
};

const importTargetOf = (
  exportsMap: PlatformExports,
  file: string,
  specifier: string
): string | null =>
  specifier.startsWith(PLATFORM_KEY)
    ? keyTargetOf(exportsMap, `./${specifier.slice(PLATFORM_KEY.length)}`)
    : resolveSpecifier(file, specifier);

const reexportedStems = (tree: SourceTree, target: string): string[] =>
  TYPE_BARREL.test(target)
    ? [...(tree[target] ?? '').matchAll(SPECIFIER)]
        .map(([, specifier = '']) => resolveSpecifier(target, specifier))
        .filter((path): path is string => path !== null)
        .map(stemOf)
    : [];

const outsideImportersOf = (
  tree: SourceTree,
  exportsMap: PlatformExports,
  key: string
): string[] => {
  const target = keyTargetOf(exportsMap, key) ?? '';
  const checked = new Set([stemOf(target), ...reexportedStems(tree, target)]);
  return Object.entries(tree)
    .filter(([file]) => !inModule(file) && stemOf(file) !== stemOf(target))
    .filter(([file]) => !(file.endsWith('.stories.tsx') && dirname(file) === dirname(target)))
    .filter(([file, text]) =>
      [...text.matchAll(SPECIFIER)].some(([, specifier = '']) => {
        const resolved = importTargetOf(exportsMap, file, specifier);
        return resolved !== null && checked.has(stemOf(resolved));
      })
    )
    .map(([file]) => file)
    .sort();
};

const CODE_TARGET = /\.tsx?$/;

const d4Violations = (tree: SourceTree, exportsMap: PlatformExports): string[] =>
  Object.keys(exportsMap)
    .filter((key) => key.startsWith('./hooks/') || key.startsWith('./ui/'))
    .filter((key) => CODE_TARGET.test(exportsMap[key] ?? ''))
    .filter((key) => outsideImportersOf(tree, exportsMap, key).length === 0)
    .map((key) => `${key} has no importer outside the user module`);

const realExports = (): PlatformExports =>
  (
    JSON.parse(readFileSync(join(root, 'src/platform/package.json'), 'utf8')) as {
      exports: PlatformExports;
    }
  ).exports;

describe('platform ui and hooks keys serve the shell (issue #419, D4, Story 2.11)', () => {
  it('finds an importer outside the user module for every ./hooks/* and ./ui/* key', () => {
    expect(d4Violations(realTree(), realExports())).toEqual([]);
  });

  it('admits ./ui/notification-outlet through its notifications-module importers', () => {
    const importers = outsideImportersOf(realTree(), realExports(), './ui/notification-outlet');

    expect(importers.length).toBeGreaterThan(0);
    expect(importers.every((file) => file.startsWith('src/modules/notifications/'))).toBe(true);
  });

  describe('on fixture inputs', () => {
    const exportsMap: PlatformExports = {
      './ui/x': './components/x/index.tsx',
      './hooks/use-y': './hooks/use-y.ts',
      './ui/types': './components/types/index.ts',
      './errors': './errors/index.ts',
    };
    const platform: SourceTree = {
      'src/platform/components/x/index.tsx': 'export default 1;\n',
      'src/platform/hooks/use-y.ts': 'export default 1;\n',
      'src/platform/components/types/index.ts': "export type { Z } from './z';\n",
      'src/platform/components/types/z.ts': 'export type Z = 1;\n',
      'src/modules/user/a.tsx':
        "import X from '@vilnacrm/platform-module/ui/x';\n" +
        "import useY from '@vilnacrm/platform-module/hooks/use-y';\n" +
        "import type { Z } from '@vilnacrm/platform-module/ui/types';\n",
    };

    it('fails every ./ui and ./hooks entry whose only importers are in the user module', () => {
      expect(d4Violations(platform, exportsMap)).toEqual([
        './ui/x has no importer outside the user module',
        './hooks/use-y has no importer outside the user module',
        './ui/types has no importer outside the user module',
      ]);
    });

    it('passes entries a shell file, a platform file or a re-exported file import', () => {
      const tree = {
        ...platform,
        'src/components/b.stories.tsx': "import X from '@vilnacrm/platform-module/ui/x';\n",
        'src/platform/components/x/use.ts': "import useY from '../../hooks/use-y';\n",
        'src/components/types/c.ts':
          "import type { Z } from '../../platform/components/types/z';\n",
      };

      expect(d4Violations(tree, exportsMap)).toEqual([]);
    });

    it('leaves a data key out, as no file imports a catalog it serves (Story 2.22)', () => {
      const withCatalog = { ...exportsMap, './ui/x/i18n/*.json': './ui/x/i18n/*.json' };

      expect(d4Violations(platform, withCatalog)).toEqual(d4Violations(platform, exportsMap));
    });

    it('does not count a story beside the seam as an importer', () => {
      const tree = {
        ...platform,
        'src/platform/components/x/x.stories.tsx': "import X from '.';\n",
      };

      expect(outsideImportersOf(tree, exportsMap, './ui/x')).toEqual([]);
    });

    it('does not count a barrel importing its own re-exported file', () => {
      expect(outsideImportersOf(platform, exportsMap, './ui/types')).toEqual([]);
    });
  });
});

describe('platform tests load no DI aggregator (issue #419, RP-29)', () => {
  const AGGREGATOR = '@/config/dependency-injection-config';
  const platformTests = ['tests/unit/platform', 'tests/integration/platform'].flatMap(walk);

  it('reads the moved platform tests', () => {
    expect(platformTests.length).toBeGreaterThan(0);
  });

  it('finds no platform test that imports the aggregator', () => {
    expect(
      platformTests.filter((file) => readFileSync(join(root, file), 'utf8').includes(AGGREGATOR))
    ).toEqual([]);
  });
});

const PLATFORM_ROOT = 'src/platform/';
const UNSCANNED_PLATFORM_FILE = /(?:\.d\.ts|\.stories\.tsx)$/;
const IMPORTER_ROOTS = ['src', 'tests', '.storybook'];

const importerTree = (): SourceTree =>
  Object.fromEntries(
    IMPORTER_ROOTS.flatMap(walk)
      .filter((file) => SOURCE_FILE.test(file))
      .map((file) => [file, readFileSync(join(root, file), 'utf8')])
  );

const unimportedPlatformFiles = (tree: SourceTree, exportsMap: PlatformExports): string[] => {
  const imported = new Set(
    Object.entries(tree).flatMap(([file, text]) =>
      [...text.matchAll(SPECIFIER)]
        .map(([, specifier = '']) => importTargetOf(exportsMap, file, specifier))
        .filter((target): target is string => target !== null && stemOf(target) !== stemOf(file))
        .map(stemOf)
    )
  );
  return Object.keys(tree)
    .filter((file) => file.startsWith(PLATFORM_ROOT) && !UNSCANNED_PLATFORM_FILE.test(file))
    .filter((file) => !imported.has(stemOf(file)))
    .sort();
};

describe('every platform file has an importer (issue #419, FR-4)', () => {
  it('finds no platform source file that nothing imports', () => {
    expect(unimportedPlatformFiles(importerTree(), realExports())).toEqual([]);
  });

  describe('on fixture inputs', () => {
    const exportsMap: PlatformExports = { './api-errors': './lib/api-errors/index.ts' };
    const tree: SourceTree = {
      'src/platform/lib/api-errors/index.ts': "export { default } from './api-error';\n",
      'src/platform/lib/api-errors/api-error.ts': 'export default 1;\n',
      'src/platform/types/theme/palette.ts': "import '@mui/material/styles';\n",
      'src/platform/lib/self/index.ts': "import self from '.';\n",
      'src/platform/types/ambient.d.ts': 'declare const x: 1;\n',
      'src/platform/components/x/x.stories.tsx': "import X from '.';\n",
      'src/modules/user/a.ts': "import ApiError from '@vilnacrm/platform-module/api-errors';\n",
    };

    it('fails a file nothing imports and one only importing itself, naming each', () => {
      expect(unimportedPlatformFiles(tree, exportsMap)).toEqual([
        'src/platform/lib/self/index.ts',
        'src/platform/types/theme/palette.ts',
      ]);
    });

    it('passes a file reached through its export key, a barrel or a test', () => {
      const covered = {
        ...tree,
        'tests/unit/platform/palette.test.ts':
          "import '../../../src/platform/types/theme/palette';\n",
        'src/platform/lib/other.ts': "import self from './self';\n",
      };

      expect(unimportedPlatformFiles(covered, exportsMap)).toEqual(['src/platform/lib/other.ts']);
    });
  });
});
