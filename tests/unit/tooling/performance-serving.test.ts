// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import * as ts from 'typescript';

import {
  AUTH_FORM_CHUNKS,
  AUTH_PAGE_CHUNKS,
  authFormsCacheGroup,
  authFormsVendorsCacheGroup,
  authPageVendorsCacheGroup,
  RECOVERY_FORM_CHUNKS,
  SETTINGS_CHUNKS,
  TWO_FACTOR_FORM_CHUNKS,
} from '@scripts/auth-forms-chunk-group';
import { PLATFORM_SPECIFIER, PlatformStagingAliasReader } from '@scripts/platform-staging-aliases';

const projectRoot = path.resolve(__dirname, '..', '..', '..');
const PLATFORM_EXPORTS = new PlatformStagingAliasReader(projectRoot).exportsMap();

const platformTarget = (importer: string, specifier: string): string => {
  const target = PLATFORM_EXPORTS[`./${specifier.slice(PLATFORM_SPECIFIER.length + 1)}`];
  if (target === undefined) throw new Error(`Unresolved platform key ${specifier} in ${importer}`);
  return `src/platform/${target.slice(2)}`;
};

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

const readJson = <T>(relativePath: string): T => JSON.parse(readFile(relativePath)) as T;

const WRAPPER_GUARDS: ReadonlyArray<(node: ts.Node) => boolean> = [
  ts.isParenthesizedExpression,
  ts.isAsExpression,
  ts.isSatisfiesExpression,
  ts.isNonNullExpression,
  ts.isTypeAssertionExpression,
];

const isWrapperExpression = (
  node: ts.Expression
): node is
  | ts.ParenthesizedExpression
  | ts.AsExpression
  | ts.SatisfiesExpression
  | ts.NonNullExpression
  | ts.TypeAssertion => WRAPPER_GUARDS.some((guard) => guard(node));

const unwrapExpression = (node: ts.Expression): ts.Expression =>
  isWrapperExpression(node) ? unwrapExpression(node.expression) : node;

const constructsChunkRetryLoader = (node: ts.Expression | undefined): boolean => {
  const inner = node === undefined ? undefined : unwrapExpression(node);
  return (
    inner !== undefined &&
    ts.isNewExpression(inner) &&
    ts.isIdentifier(inner.expression) &&
    inner.expression.text === 'ChunkRetryLoader'
  );
};

const moduleLevelChunkLoadersOf = (source: string): string[] =>
  ts
    .createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
    .statements.flatMap((statement) => {
      if (ts.isExportAssignment(statement)) {
        return constructsChunkRetryLoader(statement.expression) ? ['default'] : [];
      }
      if (!ts.isVariableStatement(statement)) return [];
      return statement.declarationList.declarations
        .filter((declaration) => constructsChunkRetryLoader(declaration.initializer))
        .map((declaration) => declaration.name.getText());
    });

// Static value-level module edges only: `import type` and an all-`type` specifier list are
// erased, and `import()` is a chunk boundary.
const TYPE_ONLY_SPECIFIERS = /^\{\s*type\s[^,}]+(?:,\s*type\s[^,}]+)*,?\s*\}$/;

const staticImportsOf = (source: string): string[] =>
  [...source.matchAll(/^(?:import|export)\s+(?!type\s)(?:([^'";]*?)\s+from\s+)?'([^']+)';$/gms)]
    .filter((match) => !TYPE_ONLY_SPECIFIERS.test((match[1] ?? '').trim()))
    .map((match) => match[2] ?? '');

const MODULE_EXTENSIONS = ['.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js'];

const resolveLocalModule = (importer: string, specifier: string): string | null => {
  if (specifier.startsWith(`${PLATFORM_SPECIFIER}/`)) return platformTarget(importer, specifier);
  const aliased = specifier
    .replace(/^@auth\//, 'src/modules/user/features/auth/')
    .replace(/^@\//, 'src/');
  const isLocal = aliased.startsWith('src/') || specifier.startsWith('.');
  if (!isLocal || /\.(css|json|svg)$/.test(aliased)) return null;
  const base = specifier.startsWith('.') ? path.join(path.dirname(importer), specifier) : aliased;
  const found = MODULE_EXTENSIONS.map((extension) => `${base}${extension}`).find((candidate) =>
    fs.existsSync(path.join(projectRoot, candidate))
  );
  if (!found) throw new Error(`Unresolved eager import ${specifier} in ${importer}`);
  return found;
};

interface EagerGraph {
  readonly files: ReadonlySet<string>;
  readonly muiEdges: readonly string[];
}

const eagerGraphOf = (entry: string, read: (file: string) => string = readFile): EagerGraph => {
  const files = new Set<string>();
  const muiEdges: string[] = [];
  const pending = [entry];

  while (pending.length > 0) {
    const file = pending.pop() ?? '';
    if (!files.has(file)) {
      files.add(file);
      for (const specifier of staticImportsOf(read(file))) {
        const local = resolveLocalModule(file, specifier);
        if (local) pending.push(local);
        else if (specifier.startsWith('@mui/')) muiEdges.push(`${file} -> ${specifier}`);
      }
    }
  }

  return { files, muiEdges };
};

const SHELL_ONLY_FOLDERS = [
  'src/components/ui-app-shell/',
  'src/components/ui-app-header/',
  'src/components/ui-sidebar/',
  'src/components/ui-navigation-list/',
  'src/components/ui-navigation-drawer/',
  'src/modules/user/features/settings/components/user-menu/',
];

const shellFilesOf = (files: ReadonlySet<string>): string[] =>
  [...files].filter((file) => SHELL_ONLY_FOLDERS.some((folder) => file.startsWith(folder)));

const PROTECTED_LAYOUT_ROOT = 'src/routes/protected-layout.ts';

const SHARED_WITH_EAGER_PATH = [
  'src/platform/config/env/raw-env.ts',
  'src/platform/features/session/hooks/use-session-state.ts',
  'src/platform/features/session/stores/session-store.ts',
  'src/platform/features/session/utils/sandbox-demo-restore-source.ts',
  'src/platform/features/session/utils/session-renewal-provider.ts',
  'src/platform/lib/observability/correlation-id-provider.ts',
  'src/platform/lib/observability/observability-core.ts',
  'src/platform/lib/observability/pii-scrubber.ts',
  'src/platform/lib/observability/pii-text-scrubber.ts',
  'src/platform/lib/observability/sentry-client.ts',
  'src/platform/lib/observability/sentry-config.ts',
  'src/platform/lib/observability/session-correlation.ts',
  'src/platform/lib/observability/token-text-scrubber.ts',
  'src/platform/lib/observability/web-vitals-reporter.ts',
  'src/platform/lib/reliability/chunk-load-error-detector.ts',
  'src/platform/lib/reliability/chunk-retry-loader.ts',
  'src/platform/lib/routing/platform-route-paths.ts',
  'src/platform/lib/theme/mui-theme-shell-loader.ts',
  'src/platform/lib/theme/themed-chunk-loader.ts',
];

const protectedGraphIn = (files: ReadonlySet<string>): string[] => {
  const protectedGraph = eagerGraphOf(PROTECTED_LAYOUT_ROOT).files;
  return [...files].filter((file) => protectedGraph.has(file)).sort();
};

const protectedLayoutFilesOf = (files: ReadonlySet<string>): string[] =>
  protectedGraphIn(files).filter((file) => !SHARED_WITH_EAGER_PATH.includes(file));

const CURRENT_USER_MENU = /(?:^|\/)current-user-menu(?:[./]|$)/u;

describe('performance serving config', () => {
  it('ships immutable cache headers for built static assets', () => {
    const serveConfig = readJson<{
      headers?: Array<{
        source?: string;
        headers?: Array<{ key?: string; value?: string }>;
      }>;
    }>('serve.json');

    const staticAssetRule = serveConfig.headers?.find((rule) => rule.source === '/static/**');

    expect(staticAssetRule).toBeDefined();
    expect(staticAssetRule?.headers).toContainEqual({
      key: 'Cache-Control',
      value: 'public, max-age=31536000, immutable',
    });
  });

  it('loads the explicit serve config in the production image', () => {
    const dockerfile = readFile('Dockerfile');

    expect(dockerfile).toContain('COPY --chown=node:node serve.json ./serve.json');
    expect(dockerfile).toContain('"/app/serve.json"');
  });

  it('renders runtime configuration at container start without changing the serve command', () => {
    const dockerfile = readFile('Dockerfile');

    // The ENTRYPOINT renders APP_CONFIG_* into the built HTML shell, then execs CMD (issue #145).
    expect(dockerfile).toContain(
      'COPY --chown=node:node scripts/docker-entrypoint.sh scripts/render-app-config.js ' +
        'scripts/render-security-headers.js scripts/security-headers.js ./scripts/'
    );
    expect(dockerfile).toContain('ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]');

    // The serve command itself must stay byte-identical: the entrypoint wraps it, never
    // replaces it, so the production image keeps serving `dist` with the explicit serve config.
    expect(dockerfile).toContain(
      'CMD ["serve", "-s", "dist", "-l", "tcp://0.0.0.0:3001", "-c", "/app/serve.json", ' +
        '"--no-request-logging"]'
    );
  });

  it('reads runtime configuration at boot synchronously, free of fetch, zod and tsyringe', () => {
    // Issue #145. The runtime config lives inline in the HTML shell precisely so that reading it
    // costs nothing on the critical path. Two regressions this pins against, both of which would
    // blow the auth-page Lighthouse mobile budget (lighthouse/lighthouserc.mobile.js):
    //   * an `await fetch('/app-config.json')` before render() is invisible to the preload
    //     scanner, so it serializes a full round trip onto FCP and LCP;
    //   * importing the zod-backed runtime `app-config`, or the tsyringe composition root, from
    //     the entry module drags both into the eager entrypoint chunk — the exact cost the
    //     deferred-DI auth store was built to avoid.
    const entrySource = readFile('src/index.tsx');
    // Comments legitimately discuss `await` and `fetch`; the gate is about executable code.
    const entryCode = entrySource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

    expect(entrySource).toContain(
      "import appConfigSource from '@vilnacrm/crm-platform/runtime-config';"
    );
    expect(entrySource).toContain('appConfigSource.load()');

    expect(entryCode).not.toMatch(/\bawait\b/);
    expect(entryCode).not.toContain('fetch(');
    expect(entryCode).not.toContain("'@/config/dependency-injection-config'");
    expect(entryCode).not.toContain('runtime-config/app-config');
    expect(entryCode).not.toContain("from 'zod'");
  });

  it('does not inject preload hints for every async chunk into the HTML shell', () => {
    const rsbuildConfigSource = readFile('rsbuild.config.ts');

    expect(rsbuildConfigSource).not.toContain('preload: true');
  });

  it('does not enable global async chunk prefetching for the HTML shell', () => {
    const rsbuildConfigSource = readFile('rsbuild.config.ts');

    expect(rsbuildConfigSource).not.toContain('prefetch: {');
    expect(rsbuildConfigSource).not.toContain("type: 'async-chunks'");
  });

  it('keeps route-level code splitting via the module-owned route contracts', () => {
    const mapperSource = readFile('src/routes/route-mapper.tsx');
    const appRoutesSource = readFile('src/routes/app-routes.ts');
    const comingSoonRoutesSource = readFile('src/routes/coming-soon-routes.ts');
    const authRoutesSource = readFile('src/modules/user/features/auth/routes/index.ts');
    const settingsRoutesSource = readFile('src/modules/user/features/settings/routes/index.ts');
    const routesSource = readFile('src/routes/routes.tsx');
    const rootLayoutSource = readFile('src/components/layouts/root-layout.tsx');

    // The composer maps each contract loader through React.lazy, so every page
    // still resolves via its own dynamic import() chunk; the loader wraps `route.load` in the
    // chunk-recovery loaders (issue #147) rather than replacing the contract's import().
    expect(mapperSource).toContain('lazy(() => loader.load())');
    expect(mapperSource).toContain('new ChunkRetryLoader<PageModule>(route.load)');

    // Each page is a lazy loader inside its owning module's contract, and its chunk is named
    // via webpackChunkName so the bundle-size report tracks it per route (issue #117).
    expect(appRoutesSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "[^"]+" \*\/\s*'@\/features\/home'\)/
    );
    ['not-found/not-found', 'forbidden/forbidden', 'server-error/server-error'].forEach((page) => {
      expect(appRoutesSource).toMatch(
        new RegExp(
          String.raw`import\(\s*/\* webpackChunkName: "error-page" \*/\s*` +
            String.raw`'@/components/${page}'\)`
        )
      );
    });
    expect(authRoutesSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "[^"]+" \*\/\s*'\.\/sign-up'\)/
    );
    expect(authRoutesSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "[^"]+" \*\/\s*'\.\/sign-in'\)/
    );

    expect(settingsRoutesSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "settings" \*\/\s*'\.\/user-profile'\)/
    );
    const comingSoonLoader =
      /import\(\s*\/\* webpackChunkName: "coming-soon" \*\/\s*'@\/components\/coming-soon'\)/g;
    expect(comingSoonRoutesSource.match(comingSoonLoader)).toHaveLength(8);
    expect(appRoutesSource.match(comingSoonLoader)).toBeNull();
    expect(staticImportsOf(appRoutesSource)).toContain('./coming-soon-routes');
    expect(staticImportsOf(comingSoonRoutesSource)).not.toContain('@/components/coming-soon');
    expect(settingsRoutesSource.match(comingSoonLoader)).toBeNull();
    expect(settingsRoutesSource).not.toContain('@/components/coming-soon');
    expect(staticImportsOf(appRoutesSource)).not.toContain('@/components/coming-soon');
    expect(staticImportsOf(settingsRoutesSource)).not.toContain('@/components/coming-soon');
    expect(staticImportsOf(settingsRoutesSource)).not.toContain('./user-profile');
    expect(staticImportsOf(readFile('src/routes/registry.ts'))).toContain(
      '@/modules/user/features/settings/routes'
    );

    // Pages are never statically imported (which would defeat code splitting).
    expect(routesSource).not.toContain('import SignUp');
    expect(routesSource).not.toContain('import SignIn');
    expect(routesSource).not.toContain('import Home');
    expect(appRoutesSource).not.toContain('import Forbidden');
    expect(appRoutesSource).not.toContain('import ServerError');
    expect(authRoutesSource).not.toContain("import SignUp from './sign-up'");
    expect(authRoutesSource).not.toContain("import SignIn from './sign-in'");
    expect(staticImportsOf("import ResetPassword from './reset-password';\n")).toEqual([
      './reset-password',
    ]);
    ['reset-password', 'create-new-password'].forEach((page) => {
      expect(authRoutesSource).toMatch(
        new RegExp(String.raw`import\(\s*/\* webpackChunkName: "${page}" \*/\s*'\./${page}'\)`)
      );
      expect(staticImportsOf(authRoutesSource)).not.toContain(`./${page}`);
      expect(staticImportsOf(routesSource).filter((source) => source.includes(page))).toEqual([]);
    });

    // The route-level Suspense boundary ships a non-null deferred fallback (RouteFallback),
    // never `fallback={null}` (issue #117). This pins the RootLayout boundary specifically; the
    // whole-tree rule that no Suspense anywhere in `src/` may ship a null/undefined/false/""
    // fallback, or omit one, is the `suspenseFallbackSelectors` ESLint gate in eslint.config.mjs
    // (issue #116), with must-fail fixtures in scripts/ci/eslint-gate-fixtures.mjs.
    expect(rootLayoutSource).toContain('<RouteFallback />');
    expect(rootLayoutSource).not.toContain('fallback={null}');
  });

  it('keeps the MUI theme engine off the eager path', () => {
    const { muiEdges } = eagerGraphOf('src/index.tsx');

    expect(muiEdges).toEqual(['src/providers/app-providers.tsx -> @mui/material/styles']);
    expect(readFile('src/providers/app-providers.tsx')).toContain(
      "import { StyledEngineProvider } from '@mui/material/styles';"
    );

    // Every lazy surface that renders MUI receives the theme from the parallel mui-theme chunk.
    expect(readFile('src/routes/route-mapper.tsx')).toContain('new ThemedChunkLoader(');
    expect(readFile('src/components/layouts/footer-loader.ts')).toContain('new ThemedChunkLoader(');
    expect(readFile('src/components/layouts/footer-loader.ts')).toMatch(
      new RegExp(
        String.raw`import\(\s*/\* webpackChunkName: "ui-footer" \*/\s*` +
          String.raw`'@vilnacrm/crm-platform/ui/ui-footer'\s*\)`
      )
    );
    expect(readFile('src/routes/shell-slot-factory.ts')).toContain(
      'new ThemedChunkLoader<TProps>('
    );
    expect(readFile('src/components/error-boundary/error-page-loader.ts')).toContain(
      'new ThemedChunkLoader<ErrorPageProps>('
    );
    expect(readFile('src/components/error-boundary/error-page-loader.ts')).toMatch(
      /import\(\s*\/\* webpackChunkName: "error-page" \*\/\s*'@\/components\/error-page'\)/
    );
    expect(readFile('src/platform/lib/theme/mui-theme-shell-loader.ts')).toContain(
      'webpackChunkName: "mui-theme"'
    );
  });

  it('keeps the shell, the user menu and the current-user read off the eager path (NFR-5)', () => {
    const { files, muiEdges } = eagerGraphOf('src/index.tsx');
    const eagerShell = shellFilesOf(files);
    const settingsHooks = [...files].filter((file) => file.includes('hooks/use-current-user'));

    expect(eagerShell).toEqual([]);
    expect(settingsHooks).toEqual([]);
    expect(muiEdges).toEqual(['src/providers/app-providers.tsx -> @mui/material/styles']);
  });

  it('fails the eager-path check when the composer imports a shell file (must-fail)', () => {
    const composer = 'src/routes/route-composer.tsx';
    const tainted = (file: string): string =>
      file === composer
        ? `${readFile(file)}\nimport UIAppShell from '@/components/ui-app-shell';\n`
        : readFile(file);

    const { files } = eagerGraphOf('src/index.tsx', tainted);

    expect(shellFilesOf(files)).toContain('src/components/ui-app-shell/index.tsx');
  });

  it('keeps ProtectedRoute, AppLayout and their own imports off the eager path', () => {
    const { files } = eagerGraphOf('src/index.tsx');

    expect(files.has('src/routes/route-composer.tsx')).toBe(true);
    expect(files.has('src/routes/protected-layout-loader.ts')).toBe(true);
    expect(protectedLayoutFilesOf(files)).toEqual([]);
  });

  it('shares only the listed infrastructure modules between the eager and protected graphs', () => {
    const { files } = eagerGraphOf('src/index.tsx');

    expect(protectedGraphIn(files)).toEqual(SHARED_WITH_EAGER_PATH);
  });

  it.each([
    [
      'AppLayout',
      "import AppLayout from '@/components/layouts/app-layout';",
      [
        'src/components/layouts/app-layout-frame.tsx',
        'src/components/layouts/app-layout.styles.ts',
        'src/components/layouts/app-layout.tsx',
        'src/components/layouts/app-shell-loader.ts',
        'src/components/layouts/app-shell-placeholders.tsx',
        'src/components/layouts/footer-loader.ts',
        'src/components/layouts/use-app-shell.ts',
        'src/components/layouts/use-frame-focus.ts',
        'src/platform/hooks/use-arrival-focus.ts',
      ],
    ],
    [
      'the guard',
      "import ProtectedRoute from '@/components/layouts/protected-route';",
      [
        'src/components/layouts/protected-route.tsx',
        'src/platform/features/session/hooks/use-session-redirect-state.ts',
        'src/platform/features/session/hooks/use-session-refresh.ts',
        'src/platform/features/session/hooks/use-session-token.ts',
        'src/platform/features/session/hooks/use-sign-out.ts',
        'src/platform/features/session/transformers/access-token-expiry-parser.ts',
        'src/platform/features/session/utils/session-expiry-handler.ts',
        'src/platform/features/session/utils/session-sign-out-handler.ts',
        'src/platform/lib/routing/index.ts',
      ],
    ],
  ])(
    'fails the protected-layout check when the composer imports %s (must-fail)',
    (_name, importLine, expected) => {
      const composer = 'src/routes/route-composer.tsx';
      const tainted = (file: string): string =>
        file === composer ? `${readFile(file)}\n${importLine}\n` : readFile(file);

      const { files } = eagerGraphOf('src/index.tsx', tainted);

      expect(protectedLayoutFilesOf(files)).toEqual(expected);
    }
  );

  it('loads the guard, the layout and the slot factory from one protected-layout chunk', () => {
    const loaderSource = readFile('src/routes/protected-layout-loader.ts');
    const chunkSource = readFile('src/routes/protected-layout.ts');

    expect(loaderSource.match(/import\(/g)).toHaveLength(1);
    expect(loaderSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "protected-layout" \*\/\s*'\.\/protected-layout'\s*\)/
    );
    expect(loaderSource).toContain('new ChunkRetryLoader<ProtectedLayoutModule>(');
    expect(loaderSource).not.toContain('ReloadingChunkLoader');
    expect(staticImportsOf(loaderSource)).not.toContain('./protected-layout');
    expect(staticImportsOf(chunkSource)).toEqual([
      '@/components/layouts/app-layout',
      '@/components/layouts/protected-route',
      './shell-slot-factory',
    ]);
  });

  it('loads the shell through a ThemedChunkLoader named ui-app-shell (AD-1)', () => {
    const loaderSource = readFile('src/components/layouts/app-shell-loader.ts');

    expect(loaderSource).toContain('new ThemedChunkLoader<UIAppShellProps>(');
    expect(loaderSource).toContain('new ChunkRetryLoader(');
    expect(loaderSource).not.toContain('ReloadingChunkLoader');
    expect(loaderSource).toMatch(
      /import\(\s*\/\* webpackChunkName: "ui-app-shell" \*\/\s*'@\/components\/ui-app-shell'\s*\)/
    );
    expect(staticImportsOf(readFile('src/components/layouts/app-layout.tsx'))).toEqual(
      expect.arrayContaining(['./app-shell-loader'])
    );
  });

  it('imports the user-menu and current-user chunks only through import() (AD-1)', () => {
    const settingsContract = readFile('src/modules/user/features/settings/routes/index.ts');
    const slot = readFile(
      'src/modules/user/features/settings/components/user-menu/user-menu-slot.tsx'
    );
    const currentUserLoader = readFile(
      'src/modules/user/features/settings/components/user-menu/current-user-menu-loader.ts'
    );

    expect(settingsContract).toMatch(
      new RegExp(
        String.raw`userMenu: \(\) =>\s*import\(\s*/\* webpackChunkName: "user-menu" \*/\s*` +
          String.raw`'\.\./components/user-menu/user-menu-slot'\s*\)`
      )
    );
    expect(staticImportsOf(settingsContract)).not.toContain(
      '../components/user-menu/user-menu-slot'
    );
    expect(currentUserLoader).toMatch(/import\(\s*\/\* webpackChunkName: "current-user" \*\//);
    expect(staticImportsOf(slot).filter((specifier) => CURRENT_USER_MENU.test(specifier))).toEqual(
      []
    );
    expect(staticImportsOf(slot)).toContain('./current-user-menu-loader');
  });

  it('warms the shared error-page chunk and its font faces after load (issue #309)', () => {
    const appRoutesSource = readFile('src/routes/app-routes.ts');
    const errorPageLoaderSource = readFile('src/components/error-boundary/error-page-loader.ts');
    const entrySource = readFile('src/index.tsx');
    const errorRouteChunks = appRoutesSource.match(
      /webpackChunkName: "error-page" \*\/\s*'@\/components\/(not-found|forbidden|server-error)\//g
    );

    expect(errorRouteChunks).toHaveLength(3);
    expect(appRoutesSource.match(/webpackChunkName: "/g)).toHaveLength(4);
    expect(errorPageLoaderSource).toContain('webpackChunkName: "error-page"');

    const renderAt = entrySource.lastIndexOf('root.render(');
    const prefetchAt = entrySource.indexOf(
      [
        'new PostLoadPrefetcher<ErrorPageModule | void>({',
        '    items: [errorPageLoader, new FontFaceLoader(document.fonts, ERROR_PAGE_FONT_FACES)],',
        '  }).attach(window);',
      ].join('\n')
    );

    expect(prefetchAt).toBeGreaterThan(renderAt);
    expect(renderAt).toBeGreaterThan(entrySource.indexOf('} else {'));
    expect(entrySource).toContain(
      "import errorPageLoader from '@/components/error-boundary/error-page-loader';"
    );
    expect(entrySource).toContain(
      "import ERROR_PAGE_FONT_FACES from '@/components/error-page/config/error-page-fonts';"
    );
    expect(entrySource).not.toContain('ReloadingChunkLoader');
  });

  it('keeps registration notifications out of the initial auth form chunk', () => {
    const registrationFormSource = readFile(
      'src/modules/user/features/auth/components/form-section/auth-forms/registration-form.tsx'
    );

    expect(registrationFormSource).toContain('import { type JSX, lazy, Suspense');
    expect(registrationFormSource).toContain("from 'react';");
    expect(registrationFormSource).toContain(
      'import registrationNotificationLoader from ' +
        "'@auth/utils/load-registration-notification';"
    );
    expect(registrationFormSource).toContain(
      'const RegistrationNotification = lazy(() => registrationNotificationLoader.load());'
    );
    expect(registrationFormSource).not.toContain(
      'import RegistrationNotification from ' +
        "'@auth/components/form-section/auth-forms/registration-notification';"
    );
  });

  it('keeps the sign-in notification out of the initial auth form chunk', () => {
    const loginFormSource = readFile(
      'src/modules/user/features/auth/components/form-section/auth-forms/login-form.tsx'
    );

    expect(loginFormSource).toContain(
      'import registrationNotificationLoader, {\n' +
        '  RegistrationNotificationPrefetcher,\n' +
        "} from '@auth/utils/load-registration-notification';"
    );
    expect(loginFormSource).toContain(
      'const RegistrationNotification = lazy(() => registrationNotificationLoader.load());'
    );
    expect(loginFormSource).toContain(
      'const [prefetcher] = useState(() => new RegistrationNotificationPrefetcher());'
    );
    expect(loginFormSource).toContain(
      '    prefetcher.prefetch();\n    return submitter.handleLogin(data);'
    );
    expect(loginFormSource).not.toContain(
      "from '@auth/components/form-section/auth-forms/registration-notification';"
    );
  });

  it('keeps the password-recovery copy out of the eager merged catalog', () => {
    const merged = readJson<Record<string, { translation: Record<string, unknown> }>>(
      'src/i18n/localization.json'
    );
    const policy = readJson<{ lazyCatalogs: { catalog: string; owners: string[] }[] }>(
      'config/i18n-catalog-policy.json'
    );
    const recoveryRoutes = ['reset-password', 'create-new-password'].map((route) =>
      readFile(`src/modules/user/features/auth/routes/${route}/index.tsx`)
    );
    const recoveryOwners =
      policy.lazyCatalogs.find(
        (entry) => entry.catalog === 'modules/user/features/auth/routes/recovery-catalog/i18n'
      )?.owners ?? [];
    const eagerSurfaces = [
      'modules/user/features/auth/routes/sign-in/index.tsx',
      'modules/user/features/auth/routes/sign-up/index.tsx',
      'modules/user/features/auth/components/form-section/auth-forms/login-form.tsx',
      'modules/user/features/auth/components/sign-in-notice/index.tsx',
      'components/ui-form/index.tsx',
    ];

    expect(recoveryOwners).toEqual(
      expect.arrayContaining([
        'modules/user/features/auth/routes/reset-password',
        'modules/user/features/auth/routes/create-new-password',
      ])
    );
    eagerSurfaces.forEach((surface) => {
      const owner = recoveryOwners.find(
        (candidate) => surface === candidate || surface.startsWith(`${candidate}/`)
      );
      expect({ surface, owner }).toEqual({ surface, owner: undefined });
    });
    ['en', 'uk'].forEach((locale) => {
      const namespaces = Object.keys(merged[locale]?.translation ?? {});
      expect(namespaces).toContain('sign_in');
      expect(namespaces).not.toContain('password_recovery');
      expect(namespaces).not.toContain('password_reset');
      expect(namespaces).not.toContain('password_policy');
      expect(namespaces).not.toContain('settings');
      expect(namespaces).not.toContain('notification_center');
      expect(namespaces).not.toContain('ui_notification');
    });
    expect(
      readFile('src/modules/user/features/auth/components/recovery-page-layout/index.tsx')
    ).toContain('lazyCatalogLoader.register(i18n, { en, uk });');
    recoveryRoutes.forEach((routeSource) => {
      expect(routeSource).toContain(
        "import RecoveryPageLayout from '@auth/components/recovery-page-layout';"
      );
    });
  });

  it('keeps the two-factor challenge and recovery-codes notice copy off the eager path', () => {
    const merged = readJson<Record<string, { translation: Record<string, unknown> }>>(
      'src/i18n/localization.json'
    );
    const policy = readJson<{ lazyCatalogs: { catalog: string; owners: string[] }[] }>(
      'config/i18n-catalog-policy.json'
    );
    const ownersOf = (catalog: string): string[] =>
      policy.lazyCatalogs.find((entry) => entry.catalog === catalog)?.owners ?? [];
    const challengeOwners = ownersOf('modules/user/features/auth/routes/two-factor-catalog/i18n');
    const noticeOwners = ownersOf(
      'modules/user/features/auth/components/recovery-codes-notice/i18n'
    );
    const { files } = eagerGraphOf('src/index.tsx');
    const eagerSurfaces = [
      'modules/user/features/auth/routes/sign-in/index.tsx',
      'modules/user/features/auth/components/sign-in-notice/index.tsx',
      'components/layouts/protected-route.tsx',
      'modules/user/features/auth/components/recovery-codes-banner/index.tsx',
      'modules/user/features/auth/hooks/use-two-factor-redirect.ts',
      'components/ui-form/index.tsx',
    ];
    const lazyOnly = [
      'src/modules/user/features/auth/routes/two-factor/',
      'src/modules/user/features/auth/components/two-factor/',
      'src/modules/user/features/auth/components/recovery-codes-notice/',
    ];
    const catalogEdges = [...files].flatMap((file) =>
      staticImportsOf(readFile(file))
        .filter((specifier) => /two-factor-catalog|recovery-codes-notice/.test(specifier))
        .map((specifier) => `${file} -> ${specifier}`)
    );

    expect(challengeOwners).toEqual([
      'modules/user/features/auth/routes/index.ts',
      'modules/user/features/auth/routes/two-factor',
      'modules/user/features/auth/components/two-factor',
      'modules/user/features/auth/hooks/use-challenge-banner.ts',
      'modules/user/features/auth/hooks/use-challenge-copy.ts',
    ]);
    expect(noticeOwners).toEqual([
      'modules/user/features/auth/components/recovery-codes-notice',
      'modules/user/features/auth/hooks/use-recovery-notice-message.ts',
    ]);
    eagerSurfaces.forEach((surface) => {
      const owner = [...challengeOwners, ...noticeOwners].find(
        (candidate) => surface === candidate || surface.startsWith(`${candidate}/`)
      );
      expect({ surface, owner }).toEqual({ surface, owner: undefined });
    });
    ['en', 'uk'].forEach((locale) => {
      const translation = merged[locale]?.translation ?? {};
      expect(Object.keys(translation)).not.toContain('two_factor');
      expect(Object.keys(translation)).not.toContain('recovery_codes_notice');
      expect(Object.keys(translation.sign_in ?? {})).toContain('notices');
    });
    expect(
      (merged.en?.translation.sign_in as { notices: Record<string, string> }).notices
        .two_factor_expired
    ).toBe('The sign-in confirmation has expired. Please sign in again.');
    expect(files.has('src/routes/protected-layout-loader.ts')).toBe(true);
    expect(
      files.has('src/modules/user/features/auth/components/recovery-codes-banner/index.tsx')
    ).toBe(false);
    expect([...files].filter((file) => lazyOnly.some((folder) => file.startsWith(folder)))).toEqual(
      []
    );
    expect(catalogEdges).toEqual([]);
    expect(
      readFile('src/modules/user/features/auth/components/recovery-codes-banner/index.tsx')
    ).toMatch(
      new RegExp(
        String.raw`import\(\s*/\* webpackChunkName: "recovery-codes-notice" \*/\s*` +
          String.raw`'@auth/components/recovery-codes-notice'\s*\)`
      )
    );
    expect(readFile('src/modules/user/features/auth/routes/index.ts')).toMatch(
      new RegExp(
        String.raw`banner: \(\) =>\s*import\(/\* webpackChunkName: "recovery-codes-banner" \*/ ` +
          String.raw`'\.\./components/recovery-codes-banner'\)`
      )
    );
    expect(readFile('src/modules/user/features/auth/routes/two-factor/index.tsx')).toContain(
      "import en from '@auth/routes/two-factor-catalog/i18n/en.json';"
    );
    expect(readFile('src/modules/user/features/auth/routes/two-factor/index.tsx')).toContain(
      'lazyCatalogLoader.register(i18n, { en, uk });'
    );
    expect(
      readFile('src/modules/user/features/auth/components/recovery-codes-notice/index.tsx')
    ).toContain("import en from './i18n/en.json';");
    expect(
      readFile('src/modules/user/features/auth/components/recovery-codes-notice/index.tsx')
    ).toContain('lazyCatalogLoader.register(i18n, { en, uk });');
  });

  it.each([
    'sign-in/sign-in-form-section.tsx',
    'reset-password/reset-password-form-section.tsx',
    'create-new-password/create-new-password-form-section.tsx',
  ])('loads the auth tokens and the sign-in processor on submit, not with %s', (entry) => {
    const { files } = eagerGraphOf(`src/modules/user/features/auth/routes/${entry}`);
    const submitOnly = [
      'src/modules/user/config/tokens.ts',
      'src/modules/user/features/auth/utils/sign-in-submit-processor.ts',
      'src/modules/user/features/auth/data-providers/graphql-sign-in-provider.ts',
      'src/modules/user/features/auth/data-providers/password-recovery-provider.ts',
    ];

    expect(submitOnly.filter((file) => files.has(file))).toEqual([]);
    expect(files.has('src/modules/user/features/auth/stores/index.ts')).toBe(true);
  });

  it('imports the sign-in processor and the auth tokens only through a chunk-retry loader', () => {
    const signInSubmit = readFile('src/modules/user/features/auth/hooks/use-sign-in-submit.ts');
    const recoveryRun = readFile('src/modules/user/features/auth/hooks/use-recovery-run.ts');

    expect(signInSubmit).toContain(
      '  const processorLoader = new ChunkRetryLoader(\n' +
        "    () => import('@auth/utils/sign-in-submit-processor')\n  );"
    );
    expect(moduleLevelChunkLoadersOf(signInSubmit)).toEqual([]);
    expect(recoveryRun).toContain(
      '  const [tokensLoader] = useState(\n' +
        "    () => new ChunkRetryLoader(() => import('@/modules/user/config/tokens'))\n  );"
    );
    expect(moduleLevelChunkLoadersOf(recoveryRun)).toEqual([]);
    expect(staticImportsOf(signInSubmit)).not.toContain('@/modules/user/config/tokens');
    expect(staticImportsOf(recoveryRun)).not.toContain('@/modules/user/config/tokens');
  });

  it('keeps the e-mail token pages, their copy and the auth tokens off the eager path', () => {
    const authRoutesSource = readFile('src/modules/user/features/auth/routes/index.ts');
    const redeem = readFile('src/modules/user/features/auth/hooks/use-email-token-redeem.ts');
    const merged = readJson<Record<string, { translation: Record<string, unknown> }>>(
      'src/i18n/localization.json'
    );
    const { files } = eagerGraphOf('src/index.tsx');

    ['confirm-email', 'email-change-confirm', 'email-change-cancel'].forEach((page) => {
      expect(authRoutesSource).toMatch(
        new RegExp(String.raw`import\(\s*/\* webpackChunkName: "${page}" \*/\s*'\./${page}'\)`)
      );
      expect(staticImportsOf(authRoutesSource)).not.toContain(`./${page}`);
    });
    expect(
      [...files].filter((file) =>
        /email-token|confirm-email|email-change-(confirm|cancel)/.test(file)
      )
    ).toEqual([]);
    ['en', 'uk'].forEach((locale) => {
      expect(Object.keys(merged[locale]?.translation ?? {})).not.toContain('email_token');
    });
    expect(staticImportsOf(redeem)).toEqual(['react', '@auth/utils/email-token-redeem-handler']);
  });

  const REDEEM_HANDLER = 'src/modules/user/features/auth/utils/email-token-redeem-handler.ts';
  const CONTAINER_IMPORT = new RegExp(
    String.raw`import\(\s*'(@/config/dependency-injection-config|` +
      String.raw`@/modules/user/config/tokens|@auth/stores)'|containerProvider\.load\(\s*'(shell)'`
  );

  it('recognises the lazy container loads of the auth composition root and the renewer', () => {
    const loads = [
      'src/modules/user/features/auth/stores/index.ts',
      'src/modules/user/features/auth/data-providers/session-renewal-adapter.ts',
    ].flatMap((file) =>
      [...readFile(file).matchAll(new RegExp(CONTAINER_IMPORT, 'g'))].map(
        ([, specifier, holder]) => specifier ?? holder
      )
    );

    expect(loads).toContain('shell');
    expect(loads).toContain('@/modules/user/config/tokens');
  });

  it.each(['confirm-email', 'email-change-confirm', 'email-change-cancel'])(
    'redeems the %s token without Apollo, zod or the container on the page',
    (page) => {
      const { files } = eagerGraphOf(`src/modules/user/features/auth/routes/${page}/index.tsx`);
      const heavy = [...files].flatMap((source) =>
        staticImportsOf(readFile(source))
          .filter((specifier) =>
            /^(tsyringe|reflect-metadata|zod|@apollo\/|graphql)/.test(specifier)
          )
          .map((specifier) => `${source} -> ${specifier}`)
      );
      const containerLoads = [...eagerGraphOf(REDEEM_HANDLER).files].filter((source) =>
        CONTAINER_IMPORT.test(readFile(source))
      );

      expect(files).toContain(REDEEM_HANDLER);
      expect(heavy).toEqual([]);
      expect(containerLoads).toEqual([]);
    }
  );

  it('finds every module-level chunk-retry loader shape and ignores one built per mount', () => {
    const source = [
      "const plain = new ChunkRetryLoader(() => import('./a'));",
      "export const typed: ChunkRetryLoader<Module> = new ChunkRetryLoader(() => import('./b'));",
      'let multiline =',
      '  new ChunkRetryLoader(',
      "    () => import('./c')",
      '  );',
      "const cast = (new ChunkRetryLoader(() => import('./d')) as Loader);",
      "export default new ChunkRetryLoader(() => import('./e'));",
      'export function useLoader(): Loader {',
      "  const local = new ChunkRetryLoader(() => import('./f'));",
      '  return local;',
      '}',
      "const other = new OtherLoader(() => import('./g'));",
    ].join('\n');

    expect(moduleLevelChunkLoadersOf(source)).toEqual([
      'plain',
      'typed',
      'multiline',
      'cast',
      'default',
    ]);
  });

  it('wires both auth-form groups to the chunk names the form and settings loaders emit', () => {
    const rsbuildConfigSource = readFile('rsbuild.config.ts');
    const loaderChunkName = (route: string): string | undefined =>
      /webpackChunkName: "([^"]+)"/.exec(
        readFile(`src/modules/user/features/auth/routes/${route}/form-section-loader.ts`)
      )?.[1];
    const settingsChunkName = /webpackChunkName: "([^"]+)" \*\/\s*'\.\/user-profile'/.exec(
      readFile('src/modules/user/features/settings/routes/index.ts')
    )?.[1];

    expect(rsbuildConfigSource.replace(/\s+/g, ' ')).toContain(
      'cacheGroups: { authFormsVendors: authFormsVendorsCacheGroup(), ' +
        'authForms: authFormsCacheGroup(), authPageVendors: authPageVendorsCacheGroup(), },'
    );
    expect(authPageVendorsCacheGroup().name).toBe('auth-page-vendors');
    expect(
      AUTH_PAGE_CHUNKS.map((chunk) =>
        readFile('src/modules/user/features/auth/routes/index.ts').includes(
          `webpackChunkName: "${chunk}"`
        )
      )
    ).toEqual([true, true]);
    expect([authFormsVendorsCacheGroup().name, authFormsCacheGroup().name]).toEqual([
      'auth-forms-vendors',
      'auth-forms',
    ]);
    [authFormsVendorsCacheGroup(), authFormsCacheGroup()].forEach((group) => {
      const selects = group.chunks as (chunk: { name: string | undefined }) => boolean;
      expect(
        ['sign-in', 'sign-up', 'reset-password', 'create-new-password'].map((route) =>
          selects({ name: loaderChunkName(route) })
        )
      ).toEqual([true, true, true, true]);
      expect(selects({ name: settingsChunkName })).toBe(true);
      expect(selects({ name: loaderChunkName('two-factor') })).toBe(true);
    });
    expect(AUTH_FORM_CHUNKS).toEqual(['sign-in', 'sign-up'].map(loaderChunkName));
    expect(RECOVERY_FORM_CHUNKS).toEqual(
      ['reset-password', 'create-new-password'].map(loaderChunkName)
    );
    expect(SETTINGS_CHUNKS).toEqual([settingsChunkName]);
    expect(TWO_FACTOR_FORM_CHUNKS).toEqual([loaderChunkName('two-factor')]);
  });
});

describe('the notification chunks of the bell (issue #391)', () => {
  const COMPONENTS = 'src/modules/notifications/features/notifications/components';
  const CHUNKS = [
    ['notifications-history', 'notification-history-panel', 'NotificationHistoryPanelModule'],
    ['notifications-notice', 'bell-outcome-notice', 'BellOutcomeNoticeModule'],
  ] as const;
  const HEAVY = /^(tsyringe|reflect-metadata|zod|@apollo\/|graphql)/;

  const walkSources = (directory: string): string[] =>
    fs.readdirSync(path.join(projectRoot, directory), { withFileTypes: true }).flatMap((entry) => {
      const relative = `${directory}/${entry.name}`;
      return entry.isDirectory() ? walkSources(relative) : [relative];
    });

  const shippedSources = (): string[] =>
    walkSources('src').filter((source) => /(?<!\.stories)\.tsx?$/.test(source));

  it.each(CHUNKS)('reaches %s only through one named dynamic import()', (chunk, file, module) => {
    const loaderSource = readFile(`${COMPONENTS}/${file}-loader.ts`);

    expect(loaderSource.match(/import\(/g)).toHaveLength(1);
    expect(loaderSource).toMatch(
      new RegExp(String.raw`import\(\s*/\* webpackChunkName: "${chunk}" \*/\s*'\./${file}'\s*\)`)
    );
    expect(loaderSource).toContain(`new ChunkRetryLoader<${module}>(`);
    expect(staticImportsOf(loaderSource)).not.toContain(`./${file}`);
  });

  it.each(CHUNKS)('has no static import of the %s module outside its loader', (_chunk, file) => {
    const importers = shippedSources()
      .filter((source) => !source.endsWith(`${file}-loader.ts`))
      .filter((source) =>
        staticImportsOf(readFile(source)).some((specifier) => specifier.endsWith(`/${file}`))
      );

    expect(importers).toEqual([]);
  });

  it('loads the notifications shell slot only through its named contract import()', () => {
    const contract = readFile('src/modules/notifications/features/notifications/routes/index.ts');
    const importers = shippedSources().filter((source) =>
      staticImportsOf(readFile(source)).some((specifier) =>
        specifier.endsWith('/notifications-shell-slot')
      )
    );

    expect(contract.match(/import\(/g)).toHaveLength(1);
    expect(contract).toMatch(
      new RegExp(
        String.raw`notifications: \(\) =>\s*import\(\s*` +
          String.raw`/\* webpackChunkName: "notifications-shell" \*/\s*` +
          String.raw`'\.\./components/notifications-shell-slot'\s*\)`
      )
    );
    expect(importers).toEqual([]);
  });

  it('names no notifications-bell chunk anywhere', () => {
    const named = walkSources('src').filter((source) =>
      readFile(source).includes('notifications-bell')
    );

    expect(named).toEqual([]);
  });

  const heavyEdgesOf = (file: string): string[] => {
    const { files } = eagerGraphOf(file);
    const edges = [...files].flatMap((source) =>
      staticImportsOf(readFile(source)).map((specifier) => `${source} -> ${specifier}`)
    );

    return [
      ...edges.filter((edge) => HEAVY.test(edge.split(' -> ')[1] ?? '')),
      ...edges.filter((edge) => /dependency-injection-config/.test(edge)),
      ...[...files].filter((source) => /\/(di|tokens)\.ts$/.test(source)),
    ];
  };

  it.each([
    ['notifications-shell', 'notifications-shell-slot'],
    ...CHUNKS.map(([chunk, file]): [string, string] => [chunk, file]),
  ] as [string, string][])(
    'keeps tsyringe, the container, Apollo and zod out of %s',
    (_chunk, file) => {
      expect(heavyEdgesOf(`${COMPONENTS}/${file}.tsx`)).toEqual([]);
    }
  );

  it.each([
    ['tsyringe', 'src/config/dependency-injection-config.ts', / -> tsyringe$/],
    [
      'the composition root',
      'tests/utils/shell-container.ts',
      / -> .*dependency-injection-config$/,
    ],
    ['Apollo', 'src/modules/user/lib/apollo/apollo-link-factory.ts', / -> @apollo\//],
    [
      'zod',
      'src/platform/config/runtime-config/app-config-schema.ts',
      / -> (?:\.\.\/config\/)?zod$/,
    ],
  ])('finds an import of %s', (_label, file, edge) => {
    expect(heavyEdgesOf(file)).toContainEqual(expect.stringMatching(edge));
  });
});
