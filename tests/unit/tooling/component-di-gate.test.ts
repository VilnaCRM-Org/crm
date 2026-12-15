import { execFileSync } from 'node:child_process';
import path from 'node:path';

const PROBE_SCRIPT = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'scripts',
  'ci',
  'probe-di-component-gates.mjs'
);

const report = JSON.parse(
  execFileSync(process.execPath, [PROBE_SCRIPT], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
) as {
  eslint: Record<string, string[]>;
  depcruise: Record<string, string[]>;
};

describe('component DI gate (issue #128)', () => {
  it('ESLint fails a component that news a behavioral class', () => {
    expect(report.eslint.component).toHaveLength(1);
    expect(report.eslint.component?.[0]).toContain('useService(TOKENS.X)');
  });

  it.each([
    ['built-in constructors', 'builtins'],
    ['the auth render path', 'authCarveOut'],
    ['the route composer/mapper singletons', 'routeShellCarveOut'],
    ['the app entrypoint', 'appEntrypointCarveOut'],
    ['story files', 'story'],
    ['test files', 'test'],
    ['hooks, which stay a review-gate concern', 'hook'],
  ])('ESLint exempts %s', (_label, fixture) => {
    expect(report.eslint[fixture]).toEqual([]);
  });

  it('ESLint gates the root error boundary like any other component (issue #116)', () => {
    expect(report.eslint.rootErrorBoundary).toHaveLength(1);
  });

  it('ESLint still gates a functional error-boundary descendant', () => {
    expect(report.eslint.errorBoundaryDescendant).toHaveLength(1);
  });

  it('ESLint still gates a non-shell file under src/routes', () => {
    expect(report.eslint.routeShellOtherFile).toHaveLength(1);
  });

  it('dependency-cruiser fails a component value-importing a service', () => {
    expect(report.depcruise.valueImport).toEqual(['components-no-direct-injectable-import']);
  });

  it('dependency-cruiser allows the same import as a type-only import', () => {
    expect(report.depcruise.typeImport).toEqual([]);
  });

  it('dependency-cruiser fails a component value-importing a module-level transformer', () => {
    expect(report.depcruise.moduleTransformerValueImport).toEqual([
      'components-no-direct-injectable-import',
    ]);
  });

  it('dependency-cruiser allows a type-only import of a module-level transformer', () => {
    expect(report.depcruise.moduleTransformerTypeImport).toEqual([]);
  });

  it.each(['dataProvider', 'transformer'])(
    'dependency-cruiser fails a component value-importing a feature %s',
    (layer) => {
      expect(report.depcruise[`${layer}ValueImport`]).toEqual([
        'components-no-direct-injectable-import',
      ]);
    }
  );

  it.each(['dataProvider', 'transformer'])(
    'dependency-cruiser allows a type-only import of a feature %s',
    (layer) => {
      expect(report.depcruise[`${layer}TypeImport`]).toEqual([]);
    }
  );

  it('dependency-cruiser leaves the auth carve-out to no-feature-ui-to-services', () => {
    expect(report.depcruise.authCarveOut).toEqual(['no-feature-ui-to-services']);
  });

  it('dependency-cruiser keeps the DI bridge off the container-free paint path', () => {
    expect(report.depcruise.authImportsBridge).toEqual(['no-paint-path-import-di-bridge']);
  });

  it('dependency-cruiser catches the bridge reached through an intermediate component', () => {
    expect(report.depcruise.authReachesBridgeIndirectly).toEqual([
      'no-paint-path-import-di-bridge',
    ]);
  });

  it('dependency-cruiser keeps the bridge out of the eagerly evaluated app shell', () => {
    expect(report.depcruise.eagerShellImportsBridge).toEqual(['no-eager-shell-import-di-bridge']);
  });

  it('dependency-cruiser lets the auth path and the app shell reach the container holder', () => {
    expect(report.depcruise.authImportsHolder).toEqual([]);
    expect(report.depcruise.eagerShellImportsHolder).toEqual([]);
  });

  it('dependency-cruiser allows a lazily routed page to use the bridge', () => {
    expect(report.depcruise.lazyRouteReachesBridge).toEqual([]);
  });

  it('dependency-cruiser passes the root error boundary on its lib and sibling imports', () => {
    expect(report.depcruise.rootErrorBoundaryImportsLib).toEqual([]);
  });

  it('dependency-cruiser gates the root error boundary and its descendants alike (#116)', () => {
    expect(report.depcruise.rootErrorBoundaryImportsService).toEqual([
      'components-no-direct-injectable-import',
    ]);
    expect(report.depcruise.errorBoundaryDescendant).toEqual([
      'components-no-direct-injectable-import',
    ]);
  });
});
