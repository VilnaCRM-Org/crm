import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');
const MODULE_ROOT = 'src/modules/user';
const SOURCE_FILE = /\.(?:ts|tsx|js|jsx)$/;
const SPECIFIER = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;

type SourceTree = Readonly<Record<string, string>>;

interface CensusLists {
  readonly shellImporters: readonly string[];
  readonly moduleShellTargets: readonly string[];
}

const SHELL_IMPORTERS_OF_THE_MODULE = [
  'src/config/dependency-injection-config.ts',
  'src/routes/protected-layout.ts',
  'src/routes/registry.ts',
];

const SHELL_PATHS_THE_MODULE_IMPORTS = [
  'src/api/generated/graphql',
  'src/assets/icons/edit-02.svg',
  'src/assets/icons/shell/chevron-left.svg',
  'src/assets/icons/social/facebook-color.svg',
  'src/assets/icons/social/github-color.svg',
  'src/assets/icons/social/google-color.svg',
  'src/assets/icons/social/twitter-color.svg',
  'src/assets/notification/confetti.svg',
  'src/assets/notification/error.svg',
  'src/assets/notification/settings.svg',
  'src/components/error-boundary/styles',
  'src/components/error-boundary/ui-error-boundary',
  'src/components/layouts/app-layout.styles',
  'src/components/route-fallback',
  'src/components/skeletons/auth-skeleton',
  'src/components/skeletons/base/auth-form-shared-styles',
  'src/components/skeletons/ui-skeleton-block',
  'src/components/types/auth-skeleton',
  'src/components/types/error-boundary',
  'src/components/types/ui-app-shell',
  'src/components/types/ui-form',
  'src/components/types/ui-password-policy-rules',
  'src/components/types/ui-sidebar',
  'src/components/ui-app-shell/use-shell-layout',
  'src/components/ui-back-to-main',
  'src/components/ui-breakpoints',
  'src/components/ui-button',
  'src/components/ui-checkbox',
  'src/components/ui-footer',
  'src/components/ui-form',
  'src/components/ui-form-field',
  'src/components/ui-form-field/styles',
  'src/components/ui-form-input-field',
  'src/components/ui-form/styles',
  'src/components/ui-link',
  'src/components/ui-link-button',
  'src/components/ui-live-status',
  'src/components/ui-notification-outlet',
  'src/components/ui-outlined-small-button',
  'src/components/ui-password-field',
  'src/components/ui-password-policy-rules',
  'src/components/ui-pin-input',
  'src/components/ui-server-field-error',
  'src/components/ui-shell-content',
  'src/components/ui-status-badge',
  'src/components/ui-text-link',
  'src/components/ui-typography',
  'src/config/dependency-injection-config',
  'src/config/env/preloaded-auth-token',
  'src/config/env/raw-env',
  'src/config/env/sandbox-demo-session-provider',
  'src/config/runtime/app-config-source',
  'src/config/types/module-registrar',
  'src/config/zod',
  'src/hooks/types/use-abortable-submit',
  'src/hooks/use-abortable-submit',
  'src/hooks/use-arrival-focus',
  'src/hooks/use-arrival-notice',
  'src/hooks/use-connectivity',
  'src/hooks/use-notifications',
  'src/hooks/use-once-callback',
  'src/hooks/use-page-title',
  'src/hooks/use-submit-retry',
  'src/i18n',
  'src/lib/live-region/alternating-mark',
  'src/lib/locale-catalog/lazy-catalog-loader',
  'src/lib/notifications/types/notification-draft',
  'src/lib/notifications/types/notification-kind',
  'src/lib/reliability/chunk-retry-loader',
  'src/lib/reliability/request-deadline-factory',
  'src/lib/reliability/types/module-loader',
  'src/lib/reliability/types/recoverable-error',
  'src/providers/di',
  'src/providers/mui-theme/mui-theme-shell-loader',
  'src/providers/mui-theme/themed-chunk-loader',
  'src/routes/route-paths',
  'src/routes/types/navigation-state',
  'src/routes/types/protected-outlet-context',
  'src/routes/types/route-module',
  'src/services/error',
  'src/services/error-reporting/boundary-error-reporter',
  'src/services/error/tokens',
  'src/services/https-client/http-error',
  'src/services/https-client/http-error-guard',
  'src/services/https-client/tokens',
  'src/services/observability/apollo-link-factory',
  'src/services/observability/correlation-id-provider',
  'src/services/observability/observability-core',
  'src/services/observability/session-correlation',
  'src/services/observability/tokens',
  'src/services/observability/unseen-failure-reporter',
  'src/services/security-events/tokens',
  'src/services/types/error-reporting',
  'src/services/types/https-client/https-client',
  'src/services/types/observability/observability',
  'src/services/types/security-events/security-event',
  'src/styles/colors',
  'src/styles/focus-ring',
  'src/utils/get-graphql-url',
  'src/utils/use-focus-on-mount',
  'src/utils/user-service-api-url',
];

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
      all.filter(([file, target]) => inModule(file) && !inModule(target)).map(([, t]) => t)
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

  it('counts three shell files that import the user module', () => {
    expect(SHELL_IMPORTERS_OF_THE_MODULE).toHaveLength(3);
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
        'src/modules/user/store/probe.ts': "export { default } from '@/services/error';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'module import unlisted: src/services/error',
      ]);
    });

    it('fails a listed shell path the module no longer imports', () => {
      const tree = {
        ...cleanTree,
        'src/modules/user/features/auth/routes/index.ts': "import Local from './local';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual(['module import stale: src/config/env']);
    });

    it('reads the @auth alias as the module and leaves the platform out', () => {
      const tree = {
        ...cleanTree,
        'src/routes/probe.ts': "import type { X } from '@auth/types/x';\n",
        'src/modules/user/store/probe.ts':
          "import { ApiError } from '@vilnacrm/crm-platform/errors';\n",
      };

      expect(censusErrors(tree, fixtureLists)).toEqual([
        'shell importer unlisted: src/routes/probe.ts',
      ]);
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
