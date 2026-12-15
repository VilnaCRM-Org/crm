/**
 * Issue #130 — "inside a class, only call behavioral collaborators obtained through DI".
 *
 * This module is the SINGLE SOURCE OF TRUTH for the gate. It is consumed by both
 * enforcement layers so they can never drift apart:
 *
 *   - `eslint.config.mjs`      → the import-specifier layer (`no-restricted-syntax`),
 *                                which reports on the exact `import` line.
 *   - `.dependency-cruiser.js` → the module-graph layer (`injectable-classes-no-value-imports`),
 *                                which resolves aliases/barrels and distinguishes `type-only`
 *                                dependencies from value dependencies.
 *
 * ESLint sees import *specifiers* (`'./api-status-error-factory'`, `'@auth/utils/...'`) and
 * dependency-cruiser sees resolved *paths* (`src/modules/.../api-status-error-factory.ts`), so
 * each policy entry carries both forms side by side. The rule-rot guard
 * `tests/unit/tooling/di-collaborator-gate.test.ts` fails the build when an entry goes stale,
 * when the two layers disagree, or when a carve-out starts hiding an `@injectable()` class.
 *
 * Companion gate: `.tsx` component-side consumption is governed by issue #128
 * (`components-no-direct-injectable-import`). The two scopes are disjoint (`.ts` here,
 * `.tsx` there), so no edge is flagged twice.
 */

/** Escapes a literal file path for embedding in a dependency-cruiser regex. */
const toExactPathRegex = (relativePath) =>
  `^${relativePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

/**
 * Structural carve-outs that apply by file *kind* rather than by name.
 * Each entry supplies the ESLint glob and the dependency-cruiser regex for the same set.
 */
const FILE_KIND_PATTERNS = [
  {
    id: 'react-components',
    reason:
      'React components are `.tsx` and belong to the companion component gate (issue #128). ' +
      "ESLint's `files` globs are `.ts`-only, so dependency-cruiser needs this explicitly or a " +
      '`.tsx` placed in a gated directory would be flagged by both rules.',
    globs: ['**/*.tsx'],
    paths: ['[.]tsx$'],
  },
  {
    id: 'tests-and-stories',
    reason: 'Tests and stories are consumers, not collaborators — they may construct anything.',
    globs: ['**/*.test.*', '**/*.spec.*', '**/*.stories.*', '**/*.d.ts'],
    paths: ['[.](?:test|spec|stories)[.]tsx?$', '[.]d[.]ts$'],
  },
  {
    id: 'type-only-files',
    reason: 'Type-only files (issue #88) carry no runtime imports at all.',
    globs: ['**/types.ts', '**/types/**/*.ts'],
    paths: ['/types[.]ts$', '/types/'],
  },
  {
    id: 'react-hooks',
    reason: 'Hooks are React functions (exempt as in issue #100); they bridge UI to state.',
    globs: ['**/use-*.ts'],
    paths: ['/use-[a-z0-9-]+[.]ts$'],
  },
  {
    id: 'composition-roots',
    reason:
      'Composition roots MUST value-import every concrete class in order to register it — ' +
      'that is their job (issue #109).',
    globs: ['**/di.ts'],
    paths: ['/di[.]ts$'],
  },
  {
    id: 'token-modules',
    reason: 'Token modules declare frozen Symbol maps and import nothing behavioral.',
    globs: ['**/tokens.ts'],
    paths: ['/tokens[.]ts$'],
  },
  {
    id: 'public-barrels',
    reason:
      'An index barrel is a pure re-export surface (issue #107). Re-export laundering is the ' +
      'documented residual of this gate, bounded by the barrel-purity assertion in the ' +
      'di-collaborator-gate test.',
    globs: ['**/index.ts'],
    paths: ['/index[.]ts$'],
  },
];

// A relative specifier carries no directory information, so each entry pins the module NAME on
// the relative branch and the module's real HOME on the alias branch. dependency-cruiser's `path`
// regex below is the authoritative directory check for both.
const RELATIVE = '^[.][.]?/(?:[^/]+/)*';
const ALLOWED_DEEP_PATH = '(?:/(?![.][.]?(?:/|$))[^/]+)*$';

/**
 * Import targets a logic class MAY value-import: contract and data modules, not behavior.
 *
 * `path` is matched by dependency-cruiser against the resolved module path; `specifier` is
 * matched by ESLint against the literal import string (alias or relative). `sample` is a real
 * file the entry must keep matching, so a rename cannot silently widen the allowlist.
 */
const ALLOWED_TARGET_KINDS = [
  {
    id: 'di-tokens',
    reason: 'DI token modules are frozen Symbol maps — data, and the injection mechanism itself.',
  },
  {
    id: 'typed-env',
    reason: 'The validated environment (issue #112) is frozen configuration data.',
  },
  {
    id: 'route-paths',
    reason:
      'ROUTE_PATHS, USER_ROUTE_PATHS and PLATFORM_ROUTE_PATHS are frozen route constant maps.',
  },
  {
    id: 'domain-error-classes',
    reason:
      'Domain error classes and their code map are data carriers that are thrown and matched ' +
      'with `instanceof` — substituting them through DI would defeat the type guard.',
  },
  {
    id: 'transport-error-class',
    reason: 'HttpError is a transport error class matched with `instanceof`.',
  },
  {
    id: 'message-constants',
    reason: 'Response and error message/code maps are frozen constant data.',
  },
  {
    id: 'response-contracts',
    reason:
      'A zod schema is a declarative response contract — the runtime twin of a type. Classes ' +
      'receive it as data (`{ schema }`); they never inject a schema.',
  },
  {
    id: 'graphql-documents',
    reason: 'A generated GraphQL document seam is a static query artifact, not behavior.',
  },
  {
    id: 'base-classes',
    reason:
      'Inheritance cannot be injected, so a base-class value import stays. TRADEOFF: this is the ' +
      'one place IoC is bypassed — keep base classes thin templates and prefer composition for ' +
      'behavior (review-gate concern).',
  },
  {
    id: 'public-barrels',
    reason:
      'Crossing a module/feature boundary is only legal through its index barrel (issue #107), ' +
      'and the two module/feature barrels expose data only (a domain error class and the zod ' +
      'response contracts). Infra barrels are deliberately NOT ' +
      'allowlisted — they re-export injectable implementations. The barrel-purity assertion in ' +
      'the gate test keeps the allowlisted barrels free of DI-registered implementations.',
  },
  {
    id: 'type-only-files',
    reason: 'Type-only files carry no runtime payload (issue #88).',
  },
];

/**
 * Third-party policy — position (A) with a minimal explicit ALLOWLIST.
 *
 * Behavioral libraries are wrapped behind an `@injectable()` adapter plus a token
 * (Apollo → `ApolloLinkFactory` + `AUTH_TOKENS.ApolloClient`; Sentry/web-vitals → the
 * observability boundary; zod → the `response-schemas` contract modules). Only the DI
 * mechanism and pure leaf utilities may be consumed directly.
 *
 * This is deliberately an allowlist, not a denylist of known-behavioral packages: a denylist
 * only ever forbids the libraries someone thought to name, so the next behavioral dependency
 * would slip in unchallenged. Adding a library here is a reviewable decision.
 *
 * `import type` from any library stays allowed — the gate matches value imports only.
 */
const ALLOWED_LIBRARIES = ['tsyringe', 'reflect-metadata', 'uuid'];

const ALLOWED_LIBRARY_SPECIFIER = `^(?:${ALLOWED_LIBRARIES.join('|')})(?:/.*)?$`;

/**
 * An `ImportDeclaration` creates a RUNTIME edge only when it binds a value: a default or
 * namespace binding, a non-`type` named specifier, or no specifiers at all (a side-effect
 * import). `import type … from` and `import { type A, type B } from` are erased by the
 * compiler, so they are not collaborator edges and must not be flagged — that keeps the
 * ESLint layer agreeing with dependency-cruiser's `type-only` dependency classification.
 *
 * The four alternatives are kept mutually exclusive: a bare `:not(:has(ImportSpecifier))`
 * also matches a default or namespace import, which would make those two branches
 * unobservable — deleting either would change no behaviour and no must-fail fixture could
 * pin it. Excluding both bindings narrows the last branch to the side-effect import it
 * names, so every alternative is separately load-bearing and separately pinned by
 * scripts/ci/eslint-gate-fixtures.mjs.
 */
const SIDE_EFFECT_IMPORT = [
  ':not(:has(ImportSpecifier))',
  ':not(:has(ImportDefaultSpecifier))',
  ':not(:has(ImportNamespaceSpecifier))',
].join('');

const RUNTIME_IMPORT_SHAPES = [
  ':has(ImportDefaultSpecifier)',
  ':has(ImportNamespaceSpecifier)',
  ":has(ImportSpecifier[importKind!='type'])",
  SIDE_EFFECT_IMPORT,
];

const runtimeImportSelector = () => `:matches(${RUNTIME_IMPORT_SHAPES.join(', ')})`;

/**
 * An esquery attribute regex is delimited by `/.../`, so a literal `/` inside the pattern would
 * terminate it early. Encode every slash as the `/` escape rather than `\/`: esquery's
 * handling of a backslash-escaped delimiter is not contractual (eslint/eslint#16555,
 * estools/esquery#68), and `/` also avoids CodeQL's incomplete-string-escaping finding
 * because it introduces no backslash that would itself need escaping.
 */
const esquerySource = (source) => source.replace(/\//g, '\\u002F');

const locatedTargets = (locations) => {
  const unknown = Object.keys(locations).filter(
    (id) => !ALLOWED_TARGET_KINDS.some((kind) => kind.id === id)
  );
  if (unknown.length > 0) {
    throw new Error(`di-collaborator-paths locates unknown target kinds: ${unknown.join(', ')}`);
  }
  return ALLOWED_TARGET_KINDS.map((kind) => {
    const location = locations[kind.id];
    if (location === undefined) {
      throw new Error(`di-collaborator-paths locates no files for the target kind ${kind.id}`);
    }
    return { ...kind, ...location };
  });
};

const withCompositionRoots = (files) =>
  FILE_KIND_PATTERNS.map((pattern) =>
    pattern.id === 'composition-roots'
      ? {
          ...pattern,
          globs: [...pattern.globs, ...files],
          paths: [...pattern.paths, ...files.map(toExactPathRegex)],
        }
      : pattern
  );

const withPaths = (paths) => {
  const ALLOWED_TARGETS = locatedTargets(paths.ALLOWED_TARGET_LOCATIONS);
  const EXEMPT_PATTERNS = withCompositionRoots(paths.COMPOSITION_ROOT_FILES);
  const { EXEMPT_RENDER_PATH_FILES, PROJECT_SPECIFIER } = paths;

  const exemptGlobs = () => [
    ...EXEMPT_PATTERNS.flatMap((pattern) => pattern.globs),
    ...EXEMPT_RENDER_PATH_FILES.map((file) => file.path),
  ];

  const exemptPaths = () => [
    ...EXEMPT_PATTERNS.flatMap((pattern) => pattern.paths),
    ...EXEMPT_RENDER_PATH_FILES.map((file) => toExactPathRegex(file.path)),
  ];

  const allowedTargetPaths = () =>
    ALLOWED_TARGETS.flatMap((target) => (Array.isArray(target.path) ? target.path : [target.path]));

  const allowedTargetSpecifier = () =>
    ALLOWED_TARGETS.map((target) => `(?:${target.specifier})`).join('|');

  /**
   * The `no-restricted-syntax` entries the ESLint gate installs. Built here rather than in
   * `eslint.config.mjs` so `tests/unit/tooling/di-collaborator-gate.test.ts` can feed the EXACT
   * selector strings ESLint consumes through a real `Linter` — a selector that stops parsing or
   * stops matching then fails the test suite instead of only surfacing in CI.
   */
  const collaboratorSelectors = () => {
    const runtimeImport = `ImportDeclaration[importKind!='type']${runtimeImportSelector()}`;
    const project = esquerySource(PROJECT_SPECIFIER);

    return [
      {
        selector:
          `${runtimeImport}[source.value=/${project}/]` +
          `:not([source.value=/${esquerySource(allowedTargetSpecifier())}/])`,
        message:
          'Value-importing a project module inside a logic class bypasses DI — inject the ' +
          'collaborator with @inject(TOKENS.X) from its module composition root, or use ' +
          '`import type` when the import is only an annotation (issue #130).',
      },
      {
        selector:
          `${runtimeImport}:not([source.value=/${project}/])` +
          `:not([source.value=/${esquerySource(ALLOWED_LIBRARY_SPECIFIER)}/])`,
        message:
          'Value-importing a third-party library inside a logic class bypasses DI — only ' +
          `${ALLOWED_LIBRARIES.join(', ')} may be consumed directly. Wrap the library behind an ` +
          '@injectable() adapter plus a token (Apollo via ApolloLinkFactory / ' +
          'AUTH_TOKENS.ApolloClient, Sentry and web-vitals via the observability boundary, zod ' +
          'schemas via a response-schemas contract module), or use `import type` (issue #130).',
      },
    ];
  };

  const dependencyCruiserRule = (targetRoot) => ({
    name: 'injectable-classes-no-value-imports',
    comment:
      'Logic classes must obtain behavioral collaborators through DI. A direct value import ' +
      'of another project module hard-wires the collaborator at the call site, so it resists ' +
      'substitution in tests and the class only looks injectable. Use `import type` for ' +
      'annotations and @inject(TOKENS.X) for collaborators; the contract/data allowlist ' +
      '(tokens, config, domain error classes, constant maps, zod response contracts, GraphQL ' +
      'documents, base classes, public barrels) stays importable. Consumer-side .tsx is ' +
      'governed by issue #128 (components-no-direct-injectable-import) — the two scopes are ' +
      'disjoint, so no edge is flagged twice (issue #130).',
    severity: 'error',
    from: { path: paths.LOGIC_SOURCE_PATHS, pathNot: exemptPaths() },
    to: { path: targetRoot, pathNot: allowedTargetPaths(), dependencyTypesNot: ['type-only'] },
  });

  return {
    ALLOWED_LIBRARIES,
    ALLOWED_LIBRARY_SPECIFIER,
    ALLOWED_TARGETS,
    EXEMPT_PATTERNS,
    EXEMPT_RENDER_PATH_FILES,
    LOGIC_SOURCE_GLOBS: paths.LOGIC_SOURCE_GLOBS,
    LOGIC_SOURCE_PATHS: paths.LOGIC_SOURCE_PATHS,
    PROJECT_SPECIFIER,
    RESTRICTED_LIBRARY_ADAPTERS: paths.RESTRICTED_LIBRARY_ADAPTERS,
    RUNTIME_IMPORT_SHAPES,
    allowedTargetPaths,
    allowedTargetSpecifier,
    collaboratorSelectors,
    dependencyCruiserRule,
    esquerySource,
    exemptGlobs,
    exemptPaths,
    runtimeImportSelector,
    toExactPathRegex,
  };
};

module.exports = {
  ALLOWED_DEEP_PATH,
  ALLOWED_LIBRARIES,
  ALLOWED_LIBRARY_SPECIFIER,
  ALLOWED_TARGET_KINDS,
  FILE_KIND_PATTERNS,
  RELATIVE,
  RUNTIME_IMPORT_SHAPES,
  esquerySource,
  runtimeImportSelector,
  toExactPathRegex,
  withPaths,
};
