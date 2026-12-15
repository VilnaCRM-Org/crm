import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import compat from 'eslint-plugin-compat';
import eslintComments from 'eslint-plugin-eslint-comments';
import importPlugin from 'eslint-plugin-import';
import jest from 'eslint-plugin-jest';
import jestDom from 'eslint-plugin-jest-dom';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import playwright from 'eslint-plugin-playwright';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import sonarjs from 'eslint-plugin-sonarjs';
import storybook from 'eslint-plugin-storybook';
import testingLibrary from 'eslint-plugin-testing-library';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import classNamingPolicy from './config/class-naming-policy.js';
import diCollaboratorPaths from './config/di-collaborator-paths.js';
import diCollaboratorRules from './config/di-collaborator-policy.js';
import typedBoundaryPolicy from './config/typed-boundary-policy.js';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const tsconfigPath = path.join(rootDir, 'tsconfig.json');

const testFilePatterns = [
  '**/*.test.js',
  '**/*.test.jsx',
  '**/*.test.ts',
  '**/*.test.tsx',
  '**/*.spec.js',
  '**/*.spec.jsx',
  '**/*.spec.ts',
  '**/*.spec.tsx',
  '**/*.integration.test.ts',
  '**/*.integration.test.tsx',
  'tests/load/**/*.js',
  'tests/**/*.js',
  'tests/**/*.jsx',
  'tests/**/*.ts',
  'tests/**/*.tsx',
  'tests/integration/**/*.ts',
  'tests/integration/**/*.tsx',
];

const devDependencyPatterns = [
  'eslint.config.mjs',
  'jest.setup.ts',
  'playwright.config.ts',
  'rsbuild.config.ts',
  'codegen.ts',
  'plopfile.ts',
  ...testFilePatterns,
];

const importNoExtraneousDependenciesOptions = {
  devDependencies: devDependencyPatterns,
  packageDir: [rootDir],
};

const testImportNoExtraneousDependenciesOptions = {
  devDependencies: true,
  packageDir: [rootDir],
};

const tsGlobs = ['**/*.ts', '**/*.tsx'];
const jsGlobs = ['**/*.js', '**/*.jsx'];
const jsxGlobs = ['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx'];

// Source (issue #90): production source must not ship `data-testid`.
const dataTestidSelectors = [
  {
    selector: "JSXAttribute[name.name='data-testid']",
    message:
      'No data-testid in source — expose a stable id or query by role/label/text (issue #90).',
  },
  {
    selector: "Property[key.value='data-testid']",
    message: 'No data-testid prop in source — use an id instead (issue #90).',
  },
  {
    selector: "TSPropertySignature[key.value='data-testid']",
    message: 'No data-testid prop type in source — expose an id prop instead (issue #90).',
  },
];

// Source (issue #88): logic files must not declare types — interfaces and type aliases
// live in the per-feature/area `types/` folder (or a `types.ts`), never beside the logic.
// These selectors are re-included in every override that replaces `no-restricted-syntax` for
// non-React source so the type-declaration gate is never dropped by flat-config override.
const typeDeclarationSelectors = [
  {
    selector: 'TSInterfaceDeclaration',
    message:
      'No type declarations in logic files — move this interface to the nearest feature/area `types/` folder (e.g. `@auth/types/<group>/<name>`), not beside the component (issue #88).',
  },
  {
    selector: 'TSTypeAliasDeclaration',
    message:
      'No type declarations in logic files — move this type alias to the nearest feature/area `types/` folder (e.g. `@auth/types/<group>/<name>`), not beside the component (issue #88).',
  },
];

// Source (issue #332, TB-1): every value that crosses a layer carries a named type.
// Both arrays are BUILT by config/typed-boundary-policy.js (the single source the fixtures read).
// `typedBoundarySelectors` is spread into every `src` block that sets `no-restricted-syntax` —
// flat config replaces the rule per file, so a block that omits it silently un-gates its files,
// hooks included. `typedBoundaryTypeFileSelectors` goes only into the type-only block.
const typedBoundarySelectors = typedBoundaryPolicy.typedBoundarySelectors();
const typedBoundaryTypeFileSelectors = typedBoundaryPolicy.typedBoundaryTypeFileSelectors();

// Source (issue #100): non-React application code (services, repositories, mappers,
// factories, stores, utils) must not use `static` members or standalone functions.
// Static methods and free functions bind at the call site and resist substitution in
// tests; instance methods on injectable classes can be swapped for mocks/spies via the
// tsyringe DI container. React components and hooks are exempt (they are functions by
// definition) — this block targets `src/**/*.ts` only and ignores `use-*` hook files.
const noStaticOrFreeFunctionSelectors = [
  {
    selector: 'MethodDefinition[static=true]',
    message:
      'No static methods in non-React source — use an injectable instance method resolved via the DI container so collaborators can be mocked (issue #100).',
  },
  {
    selector: 'PropertyDefinition[static=true]',
    message:
      'No static fields in non-React source — hold state on an injectable instance instead (issue #100).',
  },
  {
    selector: 'Program > FunctionDeclaration',
    message:
      'No standalone functions in non-React source — make it an instance method on an injectable class (issue #100).',
  },
  {
    selector: 'Program > ExportNamedDeclaration > FunctionDeclaration',
    message:
      'No exported standalone functions in non-React source — make it an instance method on an injectable class (issue #100).',
  },
  {
    selector: 'ExportDefaultDeclaration > FunctionDeclaration',
    message:
      'No default-exported standalone functions in non-React source — make it an instance method on an injectable class (issue #100).',
  },
  {
    selector:
      "Program > VariableDeclaration > VariableDeclarator[init.type='ArrowFunctionExpression'], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type='ArrowFunctionExpression'], ExportDefaultDeclaration > ArrowFunctionExpression",
    message:
      'No top-level arrow functions in non-React source — make it an instance method on an injectable class (issue #100).',
  },
  {
    selector:
      "Program > VariableDeclaration > VariableDeclarator[init.type='FunctionExpression'], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type='FunctionExpression'], ExportDefaultDeclaration > FunctionExpression",
    message:
      'No top-level function expressions in non-React source — make it an instance method on an injectable class (issue #100).',
  },
];

// Source (issue #180): close the acknowledged issue-#89/#100 residual. The selectors above
// match only `Program`/export-level function declarations, so logic smuggled into a TOP-LEVEL
// object literal's function-valued properties (`export default { map(r) { … } }`) bypasses the
// whole gate — the trivially discoverable evasion is "wrap your free functions in an object".
// ESTree gives method shorthand (`{ m() {} }`) `value.type === 'FunctionExpression'`, so one
// value-type match covers shorthand, arrow, and function-expression properties alike; the
// `as const` / `satisfies` holders close the wrapper bypass. Accepted residuals (review-gate,
// deliberately NOT matched — widening to arbitrary-depth `Property` would flag idiomatic nested
// MUI `sx` callbacks and zustand-style slices): nested (depth > 1) literals, `Object.freeze()`
// wrappers, and dynamic property assignment (`obj.method = fn`).
const objectLiteralFnProperty =
  'Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/]';
const objectLiteralHolders = [
  'ObjectExpression',
  'TSAsExpression > ObjectExpression',
  'TSSatisfiesExpression > ObjectExpression',
];
const objectLiteralRoots = [
  'Program > VariableDeclaration > VariableDeclarator',
  'Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator',
  'ExportDefaultDeclaration',
];
const noObjectLiteralMethodSelectors = [
  {
    selector: objectLiteralRoots
      .flatMap((root) =>
        objectLiteralHolders.map((holder) => `${root} > ${holder} > ${objectLiteralFnProperty}`)
      )
      .join(', '),
    message:
      'No logic in top-level object-literal methods in non-React source — make it an instance ' +
      'method on an injectable class or module-singleton class (issues #89/#100/#180).',
  },
];

// Source (issue #129): with statics and free functions banned, the class NAME is the primary
// signal of a unit's role, so it must be `<DomainNoun…><RecognizedPatternSuffix>`. The
// denylist bans the grab-bag names (`Manager`, `Helper`, `Utils`, …) and a domain-less bare
// `Service`; the allowlist requires an approved suffix from config/class-naming-policy.js —
// the single source of truth the CLAUDE.md table is pinned against. Purely syntactic: it
// cannot tell whether a `*Mapper` maps; role↔name truthfulness stays a review-gate concern.
const classNamingSelectors = classNamingPolicy.classNamingSelectors();

// Source (issue #128): the React-layer counterpart of the #100/#180 bans above. A component must
// obtain a behavioral collaborator through the sanctioned DI bridge `useService(TOKENS.X)` from
// `@vilnacrm/platform-module/di`, never by `new`-ing it at the call site — a `new` binds it
// statically and cannot be swapped for a mock in a component test, the exact substitutability
// defeat #100 banned for non-React code. Built-in constructors are allowlisted out of the
// selector; the companion dependency-cruiser rule `components-no-direct-injectable-import` covers
// the import side.
const noNewBehavioralClassInComponentSelectors = [
  {
    selector:
      "NewExpression[callee.type='Identifier'][callee.name=/^[A-Z]/]" +
      ':not([callee.name=/^(Error|TypeError|RangeError|SyntaxError|EvalError|ReferenceError|' +
      'URIError|AggregateError|URL|URLSearchParams|Date|Map|WeakMap|Set|WeakSet|Promise|' +
      'RegExp|Array|Object|Function|Proxy|Number|String|Boolean|Symbol|BigInt|Image|Audio|' +
      'Event|CustomEvent|AbortController|AbortSignal|FormData|Headers|Request|Response|Blob|' +
      'File|FileReader|TextEncoder|TextDecoder|Intl|Worker|WebSocket|Notification|' +
      'IntersectionObserver|ResizeObserver|MutationObserver|PerformanceObserver|' +
      'ArrayBuffer|SharedArrayBuffer|DataView|Int8Array|Uint8Array|Uint8ClampedArray|' +
      'Int16Array|Uint16Array|Int32Array|Uint32Array|Float32Array|Float64Array|' +
      'BigInt64Array|BigUint64Array)$/])',
    message:
      'Do not `new` a behavioral class in a component — resolve it via the DI bridge ' +
      'useService(TOKENS.X) from @vilnacrm/platform-module/di so it stays swappable/mockable in ' +
      'tests (issue #128; cf. #100). The container-free carve-outs — auth render path, route ' +
      'composer/mapper, app entrypoint — are the only exemptions.',
  },
];

// Source (issue #112): non-React application code must not read `process.env` directly —
// import the validated, typed configuration from `@vilnacrm/platform-module/env` (or the paint-safe
// `@vilnacrm/platform-module/env/raw-env`) instead. The `src/platform/config/env/**` module and the two seam
// files left in `src/config/env/` are the only places that touch `process.env`; they are
// exempted by the override below. Re-included in the non-React `.ts` block because flat config
// replaces (does not merge) `no-restricted-syntax`.
const noProcessEnvSelectors = [
  {
    // `[property.name='env']` catches `process.env` and `process?.env`; `[property.value='env']`
    // catches the computed forms `process['env']` and `process?.['env']`.
    selector:
      "MemberExpression[object.name='process'][property.name='env']," +
      "MemberExpression[object.name='process'][property.value='env']",
    message:
      'No raw process.env reads in non-React source — import the validated env from ' +
      '@vilnacrm/platform-module/env (or @vilnacrm/platform-module/env/raw-env on the paint path) ' +
      '(issue #112).',
  },
];

// Source (issue #130): inside a logic class, behavioral collaborators must arrive through DI.
// A value import of another project module hard-wires the collaborator at the call site, so the
// dependency resists substitution in tests and the class only *looks* injectable. `import type`
// is always allowed — an annotation-only import is the sanctioned carve-out (issue #88) — as are
// the contract/data modules in the policy allowlist (tokens, config, domain error classes,
// constant maps, zod response contracts, GraphQL documents, base classes, public barrels).
// Scope, carve-outs, and allowlists live in `config/di-collaborator-policy.js` so this gate and
// the dependency-cruiser rule `injectable-classes-no-value-imports` can never drift apart.
// Consumer-side `.tsx` components are governed by the disjoint issue #128 rule, not this one.
// The selectors themselves are built in the policy module so the gate test can feed the exact
// strings ESLint consumes through a real Linter.
const diCollaboratorPolicy = diCollaboratorRules.withPaths(diCollaboratorPaths);
const noUninjectedCollaboratorSelectors = diCollaboratorPolicy.collaboratorSelectors();

// Source (issue #155): locale-sensitive rendering must go through the LocaleFormatter
// service (src/platform/lib/locale-formatter/) or the i18next formatters registered in
// src/i18n.js — never ad-hoc `Intl.*` construction or `toLocale*` calls at call sites.
// The service caches formatter instances and keys the locale off the active i18next
// language; scattered call-site construction drifts locales and defeats that cache.
// Re-included in every overlapping block because flat config replaces `no-restricted-syntax`.
const noRawIntlSelectors = [
  {
    selector: 'CallExpression[callee.property.name=/^toLocale(String|DateString|TimeString)$/]',
    message:
      'No raw toLocale* formatting — use the LocaleFormatter service ' +
      '(@vilnacrm/platform-module/locale) or an i18next formatter such as ' +
      '{{value, datetime}} (issue #155).',
  },
  {
    selector: 'CallExpression[callee.property.value=/^toLocale(String|DateString|TimeString)$/]',
    message:
      'No raw toLocale* formatting via computed access — use the LocaleFormatter service ' +
      '(@vilnacrm/platform-module/locale) or an i18next formatter such as ' +
      '{{value, datetime}} (issue #155).',
  },
  {
    selector: "MemberExpression[object.name='Intl']",
    message:
      'No raw Intl.* usage — use the LocaleFormatter service ' +
      '(@vilnacrm/platform-module/locale) or an i18next formatter such as ' +
      '{{value, currency}}, extending the service when it lacks a needed ' +
      'Intl capability (issue #155).',
  },
];

// Source (issue #116): a Suspense boundary must ship a real fallback. `fallback={null}` (or
// `undefined` / `false` / `""`) paints nothing while a lazy chunk loads and announces nothing to
// assistive technology; a bare `<Suspense>` with no `fallback` attribute is the same hole spelled
// differently. The first selector matches every nullish/empty literal handed to a `fallback`
// attribute on ANY element, so a wrapper that forwards `fallback` is gated like `<Suspense>`
// itself; the second matches `<Suspense>` / `<React.Suspense>` with no `fallback` attribute,
// and `:has` scopes the lookup to the opening element's own attributes so a child's fallback
// never satisfies its parent. Re-included in both `.tsx`-matching blocks (flat config replaces,
// never merges, `no-restricted-syntax`).
const suspenseFallbackSelectors = [
  {
    selector:
      'JSXAttribute[name.name="fallback"][value=null], ' +
      'JSXAttribute[name.name="fallback"] > Literal[value=""], ' +
      'JSXAttribute[name.name="fallback"] > JSXExpressionContainer > ' +
      ':matches(Literal[raw="null"], Identifier[name="undefined"], Literal[value=false], ' +
      'Literal[value=true], Literal[value=""])',
    message:
      'A Suspense fallback must render something — pass a real loading element such as ' +
      '<RouteFallback /> (@vilnacrm/platform-module/ui/route-fallback), ' +
      'never null/undefined/false/true/"" (issue #116).',
  },
  {
    selector:
      'JSXOpeningElement:matches([name.name="Suspense"], [name.property.name="Suspense"])' +
      ':not(:has(JSXAttribute[name.name="fallback"]))',
    message:
      'A Suspense boundary must declare a fallback — pass a real loading element such as ' +
      '<RouteFallback /> (@vilnacrm/platform-module/ui/route-fallback) (issue #116).',
  },
];

// Source (issue #116): every route the router mounts must carry an `errorElement`, and the one
// place that guarantees it is the route composer (`src/routes/route-composer.tsx`), which
// attaches one to the root, both layout routes, and every mapped page. A router built anywhere
// else — `createBrowserRouter` / `createHashRouter` / `createMemoryRouter` imported from
// `react-router`, or the same factories reached through `import * as RR` — would mount routes
// the composer never saw. Re-included in EVERY src-scoped block, the `.ts` blocks included (a
// router built in a plain module would otherwise pass), because flat config replaces, never
// merges, `no-restricted-syntax`; `src/routes/routes.tsx`, the single sanctioned construction
// site, gets its own block below that omits exactly these two selectors.
const routerConstructionSelectors = [
  {
    selector:
      'ImportDeclaration[source.value="react-router"] > ' +
      'ImportSpecifier[imported.name=/^create(Browser|Hash|Memory)Router$/]',
    message:
      'Routers are built only by the route composer, which attaches an errorElement to every ' +
      'route — import the router from @/routes/routes instead of constructing one (issue #116).',
  },
  {
    selector: 'ImportDeclaration[source.value="react-router"] > ImportNamespaceSpecifier',
    message:
      'No namespace import of react-router — it reaches the router factories that only the ' +
      'route composer may drive, which attaches an errorElement to every route (issue #116).',
  },
];

// Source (issue #116): inside the route shell, a route object literal that renders an `element`
// must also declare its OWN `errorElement`, so a render error in any page or layout is caught by
// the nearest RouteError instead of bubbling to the root boundary. The leading `>` inside `:has`
// (an esquery relative selector, accepted by the pinned 1.7) scopes both lookups to the literal's
// own properties: a nested child's errorElement never satisfies its parent, and a parent's never
// satisfies a child — the descendant form `:has(Property…)` would miss the first case.
const routeObjectShapeSelectors = [
  {
    selector:
      'ObjectExpression:has(> Property:matches([key.name="element"], [key.value="element"]))' +
      ':not(:has(> Property:matches([key.name="errorElement"], [key.value="errorElement"])))',
    message:
      'Every route object that renders an element must also carry its own errorElement — ' +
      'attach <RouteError landmark=… /> beside the element (issue #116).',
  },
];

// The selector families every `src/routes/**/*.tsx` file carries (issue #116); the three route
// blocks below add or omit the #128 `new` ban and the router-construction ban per file.
// Source (issue #110; ADR-002 for Zustand): client/UI state is read through a Zustand
// store hook, so a store cannot hand-roll its own `useSyncExternalStore` subscription — as a named
// or aliased import, a `React.` member, a computed `React['…']` member, or a destructured
// property. Re-included in EVERY src-scoped block, like the router-construction selectors,
// because flat config replaces `no-restricted-syntax` per file; no file is exempt.
const clientStateSelectors = [
  {
    selector:
      'ImportDeclaration[source.value="react"] > ' +
      'ImportSpecifier[imported.name="useSyncExternalStore"]',
    message:
      'Read client state through a Zustand store hook (ADR-002); useSyncExternalStore is not ' +
      'used in src (issue #110).',
  },
  {
    selector:
      'MemberExpression:matches([computed=false][property.name="useSyncExternalStore"], ' +
      '[computed=true][property.value="useSyncExternalStore"])',
    message:
      'Read client state through a Zustand store hook (ADR-002); useSyncExternalStore is not ' +
      'used in src (issue #110).',
  },
  {
    selector:
      'ObjectPattern > Property:matches([key.name="useSyncExternalStore"], ' +
      '[key.value="useSyncExternalStore"])',
    message:
      'Read client state through a Zustand store hook (ADR-002); useSyncExternalStore is not ' +
      'used in src (issue #110).',
  },
];

const routeShellSelectors = [
  ...dataTestidSelectors,
  ...typeDeclarationSelectors,
  ...typedBoundarySelectors,
  ...noRawIntlSelectors,
  ...suspenseFallbackSelectors,
  ...routeObjectShapeSelectors,
];

const nonReactSourceGlobs = ['src/**/*.ts'];
const nonReactSourceIgnores = [
  '**/*.stories.*',
  '**/*.test.*',
  '**/*.spec.*',
  '**/*.d.ts',
  'src/**/use-*.ts',
  'src/**/types.ts',
  'src/**/types/**/*.ts',
];

// Issue #128: the DI-bridge gate is `.tsx`-only. Hook files (`use-*.ts`) are deliberately
// out of static scope and stay a review-gate concern (see the "Honest limitation" note in
// CLAUDE.md). The carve-outs are the container-free-by-design surfaces, and they are kept
// identical to the `from.pathNot` list of the companion dependency-cruiser rule
// `components-no-direct-injectable-import` so the two gates never disagree about which file
// is exempt: the auth render path (its Lighthouse budget forbids eager DI — issue #109/#115),
// the two route-shell module singletons that `new` their own locally declared class
// (`route-composer` / `route-mapper`, issue #105 — NOT the whole `src/routes/` tree), and the
// app entrypoint. The root error boundary needs no carve-out (issue #116): `UIErrorBoundary`
// receives its reporter by prop from the entrypoint and value-imports no service, so the
// class-component-cannot-call-a-hook exemption the old `AppErrorBoundary` needed is gone with
// it. Test, story, and type-only files are excluded like every other source gate here.
const componentSourceGlobs = ['src/**/*.tsx'];
const componentDiGateIgnores = [
  '**/*.stories.*',
  '**/*.test.*',
  '**/*.spec.*',
  '**/*.d.ts',
  'src/**/types/**/*.tsx',
  'src/modules/user/features/auth/**/*.tsx',
  'src/routes/route-composer.tsx',
  'src/routes/route-mapper.tsx',
  'src/index.tsx',
];
const storyGlobs = ['**/*.stories.js', '**/*.stories.jsx', '**/*.stories.ts', '**/*.stories.tsx'];

// Issue #136 (section E): the curated eslint-plugin-sonarjs bug-pattern set. The plugin's
// `recommended` preset (231 enabled rules) is NOT adopted: measured over `src/` it reported 79
// findings, every one of them style, migration debt, or a gate this repository already owns
// (cognitive complexity is rust-code-analysis, duplication is jscpd, ReDoS is the frozen #173
// SAST set). This list keeps only rules that flag a program that does not do what it says, none
// of which fires on `src/` today, so each one is a regression guard rather than a backlog. The
// excluded rules and their reasons are recorded in CLAUDE.md, "Code-health bug patterns
// (issue #136)"; scripts/ci/sonarjs-gate-fixtures.mjs holds a must-fail and a must-pass
// fixture per rule and fails when this list and the fixtures disagree.
const sonarjsBugPatternRules = [
  // Conditions and branches
  'no-all-duplicated-branches',
  'no-duplicated-branches',
  'no-identical-conditions',
  'no-identical-expressions',
  'no-gratuitous-expressions',
  'no-inverted-boolean-check',
  'no-redundant-boolean',
  'prefer-single-boolean-return',
  'no-same-line-conditional',
  'no-redundant-jump',
  'comma-or-logical-or-case',
  'bitwise-operators',
  // Values, collections, and calls
  'no-element-overwrite',
  'no-empty-collection',
  'no-unused-collection',
  'no-collection-size-mischeck',
  'no-ignored-return',
  'no-use-of-empty-return-value',
  'no-misleading-array-reverse',
  'array-callback-without-return',
  'reduce-initial-value',
  'no-dead-store',
  'no-redundant-assignments',
  'no-useless-increment',
  'non-existent-operator',
  'for-loop-increment-sign',
  'no-unthrown-error',
  'constructor-for-side-effects',
  'no-try-promise',
  // React
  'jsx-no-leaked-render',
  'no-hook-setter-in-body',
  'no-useless-react-setstate',
  // Regular-expression correctness (not ReDoS, which #173 owns)
  'anchor-precedence',
  'existing-groups',
  'empty-string-repetition',
  'no-empty-alternatives',
];

const featureBarrelImportPattern = {
  group: ['@/features/*/*', '!@/features/*/index'],
  message: 'Import a feature through its public API barrel, not a deep internal path.',
};
const moduleBarrelImportPattern = {
  group: ['@/modules/*/*', '!@/modules/*/index'],
  message:
    'Import a module through its public API barrel (e.g. @/modules/user), ' +
    'not a deep internal path.',
};
const authPublicApiImportPattern = {
  group: ['@auth/*/*'],
  message: 'Import the auth feature through its public API (@auth), not a deep path.',
};
const moduleFeatureBarrelImportPattern = {
  group: ['@/modules/*/features/*/*', '!@/modules/*/features/*/index'],
  message:
    'Import a feature through its public API barrel (feature index), ' +
    'not a deep internal path.',
};
const sharedSourceImportPatterns = [
  featureBarrelImportPattern,
  moduleBarrelImportPattern,
  authPublicApiImportPattern,
];

const uiToolkitPackage = '@vilnacrm/ui-toolkit';
const uiToolkitSeams = [
  { subpath: 'ui-breakpoints', file: 'src/platform/components/ui-breakpoints/index.ts' },
  { subpath: 'ui-container', file: 'src/platform/components/ui-container/index.tsx' },
  { subpath: 'ui-typography', file: 'src/platform/components/ui-typography/index.tsx' },
  {
    subpath: 'ui-skeleton-text',
    file: 'src/modules/user/components/skeletons/ui-skeleton-text/index.tsx',
  },
  {
    subpath: 'ui-skeleton-block',
    file: 'src/modules/user/components/skeletons/ui-skeleton-block/index.tsx',
  },
  {
    subpath: 'ui-skeleton-button',
    file: 'src/modules/user/components/skeletons/ui-skeleton-button/index.tsx',
  },
  {
    subpath: 'ui-skeleton-input',
    file: 'src/modules/user/components/skeletons/ui-skeleton-input/index.tsx',
  },
  { subpath: 'ui-back-to-main', file: 'src/modules/user/components/ui-back-to-main/index.tsx' },
  { subpath: 'ui-checkbox', file: 'src/modules/user/components/ui-checkbox/index.tsx' },
  { subpath: 'ui-link', file: 'src/modules/user/components/ui-text-link/index.tsx' },
  { subpath: 'ui-pin-input', file: 'src/modules/user/components/ui-pin-input/index.tsx' },
  { subpath: 'ui-status-badge', file: 'src/modules/user/components/ui-status-badge/index.tsx' },
  { subpath: 'ui-button', file: 'src/modules/user/components/ui-outlined-small-button/index.tsx' },
];
const uiToolkitForbiddenPaths = [
  {
    name: uiToolkitPackage,
    message:
      'Never import the ui-toolkit root barrel — it pulls the whole kit (swiper included) into ' +
      'the bundle. Import the CRM seam under src/modules/user/components instead ' +
      '(docs/ui-toolkit.md).',
  },
  {
    name: `${uiToolkitPackage}/styles.css`,
    message:
      'Never import the ui-toolkit stylesheet — CRM ships its own woff2 fonts ' +
      '(docs/ui-toolkit.md "Fonts").',
  },
  {
    name: `${uiToolkitPackage}/ui-color-theme`,
    message:
      'Never import the ui-toolkit colour theme — it is the website palette; CRM keeps its own ' +
      'theme in src/platform/lib/theme (docs/ui-toolkit.md).',
  },
  {
    name: `${uiToolkitPackage}/ui-breakpoints`,
    importNames: ['default'],
    message:
      'The ui-breakpoints default export is the website theme (xs 375, sm 640) — import the ' +
      'named crmBreakpointsTheme / heightBreakpoints instead (docs/ui-toolkit.md).',
  },
];
const uiToolkitImportPatterns = (seamSubpath) => [
  {
    group: [
      `${uiToolkitPackage}/*`,
      `!${uiToolkitPackage}/styles.css`,
      `!${uiToolkitPackage}/ui-color-theme`,
      ...(seamSubpath ? [`!${uiToolkitPackage}/${seamSubpath}`] : []),
    ],
    message:
      'Import ui-toolkit only through its CRM seam (src/platform/components/ui-container, ' +
      'src/platform/components/ui-typography, skeletons/ui-skeleton-*, ui-back-to-main, ui-checkbox, ' +
      'ui-text-link, ui-pin-input, ui-breakpoints, and the trial seams ui-status-badge and ' +
      'ui-outlined-small-button); a subpath the product owner has neither adopted nor put on ' +
      'trial stays forbidden (docs/ui-toolkit.md).',
  },
];
const uiToolkitSeamComponentPaths = (seamSubpath) =>
  seamSubpath && seamSubpath !== 'ui-breakpoints'
    ? [
        {
          name: `${uiToolkitPackage}/${seamSubpath}`,
          allowImportNames: ['default'],
          message:
            'A ui-toolkit component seam imports its subpath default export only — the ' +
            'component itself (docs/ui-toolkit.md).',
        },
      ]
    : [];
const muiBarrelForbiddenPath = {
  name: '@mui/material',
  message:
    'Import MUI through its deep entry (`@mui/material/Box`, `@mui/material/styles`), never the ' +
    '`@mui/material` barrel (issue #419, AD-9).',
};
const notificationsTestAliasPattern = {
  group: ['@notifications', '@notifications/*'],
  message:
    'The @notifications/* alias is for tests only; import the notifications feature through ' +
    'relative paths inside it, or through @/modules/notifications (issue #419).',
};
const restrictedSourceImports = (patterns, seamSubpath) => [
  'error',
  {
    paths: [
      muiBarrelForbiddenPath,
      ...uiToolkitForbiddenPaths,
      ...uiToolkitSeamComponentPaths(seamSubpath),
    ],
    patterns: [...patterns, notificationsTestAliasPattern, ...uiToolkitImportPatterns(seamSubpath)],
  },
];

export default [
  {
    ignores: [
      'node_modules/**',
      'docker-compose.yml',
      'bun.lock*',
      'build/**',
      'coverage/**',
      'stryker.config.mjs',
      'stryker.shard.config.mjs',
      '.stryker-tmp/**',
      '.storybook/**',
      'storybook-static/**',
      'eslint.config.mjs',
      'memlab/**',
      'scripts/**',
      'checkNodeVersion.js',
      'out/**',
      'docker/**',
      'playwright-report/**',
      // Generated API contract artifacts — build output, never hand-edited or linted.
      // Excluded here the same way generated i18n JSON is kept out of the source gates.
      'src/api/generated/**',
    ],
  },

  // Base: eslint:recommended for every linted file.
  {
    files: jsxGlobs,
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
    },
  },

  // Shared plugin registry so plugin-prefixed rules resolve in every
  // config object below (flat config does not inherit plugins).
  {
    files: jsxGlobs,
    plugins: {
      '@typescript-eslint': tsPlugin,
      import: importPlugin,
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
      'eslint-comments': eslintComments,
      'testing-library': testingLibrary,
      'jest-dom': jestDom,
    },
  },

  // React (recommended + new JSX runtime — no React import needed).
  {
    files: jsxGlobs,
    ...react.configs.flat.recommended,
    settings: { react: { version: 'detect' } },
  },
  {
    files: jsxGlobs,
    ...react.configs.flat['jsx-runtime'],
  },

  // TypeScript: type-aware parser + @typescript-eslint/recommended.
  { ...tsPlugin.configs['flat/eslint-recommended'], files: tsGlobs },
  ...tsPlugin.configs['flat/recommended'].map((config) => ({
    ...config,
    files: tsGlobs,
  })),
  // testing-library / jest-dom applied across all TS sources (legacy
  // parity: these were in the `**/*.ts,**/*.tsx` override).
  {
    files: tsGlobs,
    ignores: ['**/*.d.ts'],
    rules: {
      ...testingLibrary.configs['flat/react'].rules,
      ...jestDom.configs['flat/recommended'].rules,
    },
  },

  // Playwright specs are not React Testing Library. The `page` fixture is destructured from the
  // test callback argument, which `testing-library/prefer-screen-queries` misreads as a `render()`
  // result — so this ONE rule fires on exactly the semantic `page.getByRole(...)` queries the
  // testing convention in CLAUDE.md requires, and its advice (`screen.getByRole`) is unavailable
  // there. Every other testing-library rule stays on for these suites.
  {
    files: ['tests/e2e/**/*.ts', 'tests/visual/**/*.ts'],
    rules: {
      'testing-library/prefer-screen-queries': 'off',
    },
  },

  {
    files: tsGlobs,
    ignores: ['**/*.d.ts'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: { project: tsconfigPath },
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
    },
    plugins: {
      import: importPlugin,
      'eslint-comments': eslintComments,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    settings: {
      react: { version: 'detect' },
      'import/internal-regex': '^@(?:/|stories/|vilnacrm/platform-module/)',
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs'] },
        typescript: { project: tsconfigPath, alwaysTryTypes: true },
      },
    },
    rules: {
      ...importPlugin.flatConfigs.recommended.rules,
      ...importPlugin.flatConfigs.typescript.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      // issue #164: promoted from 'warn' — a missing hook dependency ships stale-closure
      // bugs with a green ESLint status; zero violations today, so the flip is free. Since
      // `eslint-comments/no-use` bans all disable directives, intentional mount-only effects
      // must be restructured (refs / stored-callback), never suppressed. See CLAUDE.md.
      'react-hooks/exhaustive-deps': 'error',
      ...eslintComments.configs.recommended.rules,
      'eslint-comments/no-use': 'error',
      // issue #164: `react/jsx-no-bind` deliberately stays 'warn' — React's guidance does not
      // treat inline handler props as a defect, and with disables banned, promoting it would
      // force useCallback everywhere with no escape hatch (see issue #164 scope decision 2).
      'react/jsx-no-bind': 'warn',
      // issue #164: promoted from 'warn' — sequential-await perf regressions in src merged
      // silently; zero violations today. Tests stay 'off' (test-file override below).
      'no-await-in-loop': 'error',
      'no-restricted-syntax': 'warn',
      'no-alert': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'import/prefer-default-export': 'warn',
      'max-len': ['error', { code: 100 }],
      'eslint-comments/disable-enable-pair': 'off',
      'no-restricted-imports': ['error', { patterns: ['@/features/*/*'] }],
      'no-param-reassign': ['error', { props: true, ignorePropertyModificationsFor: ['state'] }],
      'no-extra-semi': 'off',
      'class-methods-use-this': 'off',
      quotes: ['error', 'single', { avoidEscape: true, allowTemplateLiterals: true }],
      'no-multiple-empty-lines': [2, { max: 2, maxEOF: 0 }],
      'linebreak-style': ['error', 'unix'],
      'react/prop-types': 'off',
      'import/no-extraneous-dependencies': ['error', importNoExtraneousDependenciesOptions],
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'object'],
          pathGroups: [{ pattern: '@/stores/hooks', group: 'internal', position: 'before' }],
          pathGroupsExcludedImportTypes: ['builtin', 'external', 'object'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'import/default': 'off',
      'import/no-named-as-default-member': 'off',
      'import/no-named-as-default': 'off',
      'import/no-unresolved': 'off',
      'import/extensions': 'off',
      'react/jsx-props-no-spreading': ['error', { exceptions: ['TextField', 'FormProvider'] }],
      'react/react-in-jsx-scope': 'off',
      'react/require-default-props': 'off',
      'react/jsx-filename-extension': ['error', { extensions: ['.jsx', '.tsx'] }],
      'jsx-a11y/anchor-is-valid': 'off',
      '@typescript-eslint/no-unused-vars': ['error'],
      semi: 'off',
      '@typescript-eslint/explicit-member-accessibility': [
        'error',
        { accessibility: 'explicit', overrides: { constructors: 'no-public' } },
      ],
      '@typescript-eslint/member-ordering': 'error',
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/explicit-module-boundary-types': ['off'],
      '@typescript-eslint/no-empty-function': ['off'],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-unused-vars': 'off',
    },
  },

  // Plain JS/JSX: no type-aware project, relax TS-specific rules.
  {
    files: jsGlobs,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  // Storybook stories.
  ...storybook.configs['flat/recommended'].map((config) => ({
    ...config,
    files: storyGlobs,
  })),

  // Type declaration files: allow `require()` style imports.
  {
    files: ['**/*.d.ts'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // Tests: relaxed import/runtime rules.
  {
    files: testFilePatterns,
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...globals.jest },
    },
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'import/extensions': 'off',
      'prefer-template': 'off',
      'no-restricted-syntax': 'off',
      'import/no-unresolved': 'off',
      'import/no-cycle': 'off',
      'class-methods-use-this': 'off',
      'no-restricted-globals': 'off',
      'no-undef': 'off',
      'no-use-before-define': 'off',
      'import/no-extraneous-dependencies': ['error', testImportNoExtraneousDependenciesOptions],
      'import/no-dynamic-require': 'off',
      'global-require': 'off',
      'no-await-in-loop': 'off',
      'react/react-in-jsx-scope': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-unused-vars': 'off',
    },
  },

  // Source: production source must not ship `data-testid` (issue #90), logic
  // files must not declare types — types live in dedicated type-only files:
  // `types.ts` or the per-feature/area `types/**` folders (issue #88) — locale-sensitive
  // rendering must go through the LocaleFormatter service, never raw `Intl`/`toLocale*`
  // (issue #155), every Suspense boundary ships a real fallback and routers are built only by
  // the route composer (issue #116). Stories/tests/`.d.ts` and the type-only files (governed by
  // the separate override below) are excluded.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'src/**/*.js', 'src/**/*.jsx'],
    ignores: [
      '**/*.stories.*',
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.d.ts',
      'src/**/types.ts',
      'src/**/types/**/*.ts',
      'src/**/types/**/*.tsx',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noRawIntlSelectors,
        ...suspenseFallbackSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #166): the `!` non-null assertion is a type-level suppression — it silences a
  // `noUncheckedIndexedAccess` result instead of narrowing it. Production source must narrow for
  // real (`??`, an explicit guard, `in`, `Map.get` + guard, optional chaining).
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },

  // Source (issue #332): `type X = { … }` is an `interface`. The stock rule autofixes
  // it, so the object-alias half of TB-1 needs no selector of its own.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
    },
  },

  // Source (issue #173): deterministic lint-level SAST over the dominant SPA XSS and
  // code-execution sink classes. This is the only security analysis that runs pre-commit
  // (Husky) and fails in seconds; CodeQL (`security testing`) is the complementary
  // dataflow layer. `eslint-suppressions.yml` already forbids inline suppression
  // directives, so these rules cannot be bypassed at the call site — fix the sink,
  // never silence it.
  // The rule set is deliberately frozen: `eslint-plugin-security`'s recommended preset is
  // NOT adopted (`detect-object-injection` et al. is noise), and
  // `security/detect-non-literal-regexp` is omitted because the auth name/email validators
  // legitimately compose `RegExp` from constant template literals.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['**/*.stories.*', '**/*.test.*', '**/*.spec.*', '**/*.d.ts'],
    plugins: { 'no-unsanitized': noUnsanitized, security },
    rules: {
      'no-unsanitized/method': 'error',
      'no-unsanitized/property': 'error',
      'react/no-danger': 'error',
      'security/detect-eval-with-expression': 'error',
      'security/detect-unsafe-regex': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },

  // Source (issue #136): the curated eslint-plugin-sonarjs bug-pattern set, at `error` because a
  // `warn` never fails `eslint .` (the issue-#164 lesson). Same scope as the #173 SAST block. No
  // later block sets a `sonarjs/*` rule, so flat config's per-rule replacement cannot drop one.
  // Fix a finding at the source; `eslint-suppressions.yml` rejects any inline directive.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['**/*.stories.*', '**/*.test.*', '**/*.spec.*', '**/*.d.ts'],
    plugins: { sonarjs },
    rules: Object.fromEntries(sonarjsBugPatternRules.map((rule) => [`sonarjs/${rule}`, 'error'])),
  },

  // Source (issue #128): components must not `new` a behavioral collaborator — resolve it
  // through the `useService` DI bridge instead. Scoped to `src/**/*.tsx` (hooks are out of
  // static scope) and ignoring the container-free auth render path and route shell. The
  // #90/#88/#155/#116 selectors are re-included because flat config replaces (does not merge)
  // `no-restricted-syntax` for files matched by more than one block — dropping them here would
  // silently un-gate data-testid, type declarations, raw Intl, null Suspense fallbacks, and
  // out-of-composer router construction for every component.
  {
    files: componentSourceGlobs,
    ignores: componentDiGateIgnores,
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noRawIntlSelectors,
        ...noNewBehavioralClassInComponentSelectors,
        ...suspenseFallbackSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #116): the route shell. Every `src/routes/**/*.tsx` file carries the
  // component families (#90/#88/#155/#128) plus the Suspense-fallback and router-construction
  // bans, and adds the route-object shape gate — a literal with an `element` must declare its
  // own `errorElement`. Ordered after the component block so it wins for the shell; the two
  // blocks after it narrow the carve-outs file by file.
  {
    files: ['src/routes/**/*.tsx'],
    ignores: ['**/*.stories.*', '**/*.test.*', '**/*.spec.*', '**/*.d.ts', 'src/**/types/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...routeShellSelectors,
        ...noNewBehavioralClassInComponentSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #116): the composer and mapper are the #128 carve-outs (they `new` their own
  // locally declared class — see `componentDiGateIgnores`), so they keep every route-shell
  // family except the `new` ban. These two files are what the shape gate is written for: every
  // route object literal they build must carry its own errorElement.
  {
    files: ['src/routes/route-composer.tsx', 'src/routes/route-mapper.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...routeShellSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #116): `src/routes/routes.tsx` is the ONLY sanctioned `createBrowserRouter`
  // site — it hands the composer's tree to react-router — so the router-construction selectors,
  // and only those, are omitted here.
  {
    files: ['src/routes/routes.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...routeShellSelectors,
        ...noNewBehavioralClassInComponentSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Type-only files (issue #88): `types.ts` and the per-feature/area `types/` folders must
  // contain ONLY type-level constructs (interface, type, type-only import/re-export,
  // `declare`). Forbid runtime syntax so type files never carry logic. Ordered after the
  // no-static (#100) block below would be wrong — the no-static block ignores these globs,
  // so this override is the last (and only) one matching type-only files. Sibling
  // `<name>.types.ts` files are intentionally NOT type-only here: types live in `types/`.
  {
    files: ['src/**/types.ts', 'src/**/types/**/*.ts', 'src/**/types/**/*.tsx'],
    ignores: ['**/*.stories.*', '**/*.test.*', '**/*.spec.*', '**/*.d.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'VariableDeclaration:not([declare=true])',
          message:
            'Type-only files must not declare runtime variables — use a type, or `declare const` for ambient typings (issue #88).',
        },
        {
          selector: 'FunctionDeclaration:not([declare=true])',
          message:
            'Type-only files must not declare functions — use a type, or `declare function` for ambient typings (issue #88).',
        },
        {
          selector: 'ClassDeclaration:not([declare=true])',
          message:
            'Type-only files must not declare classes — use an interface, or `declare class` for ambient typings (issue #88).',
        },
        {
          selector: 'TSEnumDeclaration:not([declare=true])',
          message:
            'Type-only files must not declare runtime enums — use a union type or a `declare enum` (issue #88).',
        },
        {
          selector:
            'ExpressionStatement, IfStatement, ForStatement, ForInStatement, ForOfStatement, WhileStatement, DoWhileStatement, SwitchStatement, TryStatement, ThrowStatement, WithStatement, LabeledStatement, DebuggerStatement',
          message: 'Type-only files must not contain runtime statements (issue #88).',
        },
        {
          selector: 'ExportDefaultDeclaration > *:not(TSInterfaceDeclaration)',
          message:
            'Type-only files must not default-export a runtime value — only `export default interface` is allowed (issue #88).',
        },
        {
          selector: "TSPropertySignature[key.value='data-testid']",
          message: 'No data-testid prop type in source — expose an id prop instead (issue #90).',
        },
        ...typedBoundaryTypeFileSelectors,
      ],
    },
  },

  // Source (issue #100): forbid `static` members and standalone functions in non-React
  // application code. This block matches `src/**/*.ts` only (so `.tsx` components and
  // class error boundaries are exempt) and ignores `use-*` hook files plus the type-only
  // files (governed by the override above). It re-includes the data-testid (#90),
  // type-declaration (#88), process.env (#112), and raw-Intl (#155) selectors because
  // flat config replaces (does not merge) `no-restricted-syntax` for files matched by
  // multiple blocks.
  {
    files: nonReactSourceGlobs,
    ignores: nonReactSourceIgnores,
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...noStaticOrFreeFunctionSelectors,
        ...noObjectLiteralMethodSelectors,
        ...classNamingSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noProcessEnvSelectors,
        ...noRawIntlSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #130): the non-React logic directories that hold `@injectable()` classes.
  // Ordered after the #100 block so it wins for those files, and it re-includes the #90/#88/#100/
  // #180/#112/#155 selectors because flat config replaces (does not merge) `no-restricted-syntax`.
  // The carve-outs cover composition roots, token modules, index barrels, hooks, type-only files,
  // and the container-free auth/observability render-path singletons that must stay off the
  // container for the mobile Lighthouse budget.
  {
    files: diCollaboratorPolicy.LOGIC_SOURCE_GLOBS,
    ignores: diCollaboratorPolicy.exemptGlobs(),
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...noStaticOrFreeFunctionSelectors,
        ...noObjectLiteralMethodSelectors,
        ...classNamingSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noProcessEnvSelectors,
        ...noRawIntlSelectors,
        ...noUninjectedCollaboratorSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #130): `apollo-link-factory.ts` IS the injectable adapter over Apollo, so the
  // restricted-library ban is lifted for it while the project value-import ban still applies.
  {
    files: diCollaboratorPolicy.RESTRICTED_LIBRARY_ADAPTERS.map((adapter) => adapter.path),
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...noStaticOrFreeFunctionSelectors,
        ...noObjectLiteralMethodSelectors,
        ...classNamingSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noProcessEnvSelectors,
        ...noRawIntlSelectors,
        noUninjectedCollaboratorSelectors[0],
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #112): the `src/platform/config/env/**` module and the two seam files left in
  // `src/config/env/` ARE the sanctioned boundary that reads `process.env`, so the process.env
  // ban is lifted here. The #90/#88/#100/#155
  // selectors are re-included (flat config replaces, does not merge). Ordered after the
  // non-React `.ts` block so it wins for env files; env type-only files stay governed by
  // the override above.
  {
    files: ['src/config/env/**/*.ts', 'src/platform/config/env/**/*.ts'],
    ignores: [
      '**/*.stories.*',
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.d.ts',
      'src/config/env/**/types.ts',
      'src/config/env/**/types/**/*.ts',
      'src/platform/config/env/**/types.ts',
      'src/platform/config/env/**/types/**/*.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...noStaticOrFreeFunctionSelectors,
        ...noObjectLiteralMethodSelectors,
        ...classNamingSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noRawIntlSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #155): the `src/platform/lib/locale-formatter/**` service IS the sanctioned
  // Intl boundary, so the raw-Intl ban is lifted here (and only here). Every other selector
  // — #90, #100, #88, #112 — is re-included (flat config replaces, does not merge). Ordered
  // after the non-React `.ts` block so it wins for the formatter's files; the formatter's
  // contract types live under `src/platform/types/` and stay governed by the type-only
  // override above.
  //
  // The formatter also lives inside the issue #130 logic scope
  // (`src/platform/lib/locale-formatter/**`), and this block is ordered after the #130 block, so the
  // DI collaborator selectors are re-included here too — lifting the Intl ban must not silently
  // lift the collaborator ban with it. The #130 carve-outs (composition root, token module,
  // render-path singletons) are folded into `ignores` from the shared policy so the two blocks
  // cannot drift apart.
  {
    files: ['src/platform/lib/locale-formatter/**/*.ts'],
    ignores: [
      '**/*.stories.*',
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.d.ts',
      'src/platform/lib/locale-formatter/**/types.ts',
      'src/platform/lib/locale-formatter/**/types/**/*.ts',
      ...diCollaboratorPolicy.exemptGlobs(),
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...noStaticOrFreeFunctionSelectors,
        ...classNamingSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noProcessEnvSelectors,
        ...noUninjectedCollaboratorSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Source (issue #112): React hooks (`src/**/use-*.ts`) are exempt from the #100 no-free-function
  // rule (they are functions), so the non-React `.ts` block above ignores them — but they must
  // still not read raw `process.env` or construct raw Intl formatters. Re-include the #90/#88
  // selectors plus the process.env (#112) and raw-Intl (#155) bans.
  {
    files: ['src/**/use-*.ts'],
    ignores: [
      '**/*.stories.*',
      '**/*.test.*',
      '**/*.spec.*',
      '**/*.d.ts',
      'src/**/types.ts',
      'src/**/types/**/*.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...dataTestidSelectors,
        ...typeDeclarationSelectors,
        ...typedBoundarySelectors,
        ...noProcessEnvSelectors,
        ...noRawIntlSelectors,
        ...routerConstructionSelectors,
        ...clientStateSelectors,
      ],
    },
  },

  // Tests (issue #166): `warn`, not `error` — a test may legitimately assert on fixture presence
  // — but the same sanctioned narrowing is expected in review.
  {
    files: ['tests/**/*.ts', 'tests/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'warn',
    },
  },

  // Tests (issue #90): discourage *ByTestId — prefer getByRole/getByLabelText/
  // getByText, falling back to a stable id. `warn` during staged migration
  // (mock-stub queries remain valid); promote to `error` once the suite is clean.
  {
    files: testFilePatterns,
    rules: {
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            'CallExpression[callee.property.name=/^(get|query|find)(All)?ByTestId$/], CallExpression[callee.name=/^(get|query|find)(All)?ByTestId$/]',
          message:
            'Prefer getByRole/getByLabelText/getByText; *ByTestId is a last resort (issue #90).',
        },
      ],
    },
  },

  // Tests (issue #167): a test that is skipped, focused, or asserts nothing reports
  // verification while verifying nothing — and the 100/100/100/100 Jest coverage gate
  // measures execution, not assertion, so it stays green either way. `forbidOnly` in
  // `playwright.config.ts` catches only `.only`; `.skip`/`.fixme`/`xit` merged silently.
  // Every rule is at `error`. Spec files only — helpers under `tests/visual/` and
  // `tests/utils/` are not test bodies.
  {
    files: ['tests/e2e/**/*.spec.ts', 'tests/visual/**/*.spec.ts'],
    plugins: { playwright },
    rules: {
      // `disallowFixme` is required: the rule's default only covers `.skip`, and the
      // repo's live bypasses were `test.fixme`. `allowConditional` stays at its `false`
      // default so a runtime-conditional skip is a finding too.
      'playwright/no-skipped-test': ['error', { disallowFixme: true }],
      'playwright/no-focused-test': 'error',
      // A `take*Snapshot` helper IS the assertion in every visual spec (it calls
      // `expect(...).toHaveScreenshot()`), and an `expect*` helper IS the assertion in the
      // mobile lane (`expectTouchTarget`, `expectNoHorizontalOverflow`) — the same convention
      // the Jest block declares via `assertFunctionNames`. Declared, not suppressed.
      'playwright/expect-expect': [
        'error',
        { assertFunctionPatterns: ['^take\\w*Snapshot$', '^expect\\w+$'] },
      ],
      // Promoted from `warn` once the `back-to-main.spec.ts` count-gated assertions and the
      // last fixed sleeps were burned down (issues #118, #144): a guarded assertion or a timed
      // wait is a test that can pass without verifying anything.
      'playwright/no-conditional-in-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
    },
  },
  {
    // These globs mirror `jest.config.ts` `testMatch` exactly — the client runner executes
    // `tests/unit/**/*.test.{ts,tsx,js,jsx}`, so the `.js`/`.jsx` suites (localization
    // generator, load config, memlab scenario validation, performance meta-tests) must be
    // gated too or the policy stops at the file extension rather than at the runner.
    files: [
      'tests/unit/**/*.ts',
      'tests/unit/**/*.tsx',
      'tests/unit/**/*.js',
      'tests/unit/**/*.jsx',
      'tests/integration/**/*.ts',
      'tests/integration/**/*.tsx',
      'tests/apollo-server/**/*.ts',
    ],
    plugins: { jest },
    rules: {
      // `expect*` declares the repo's shared assertion helpers (e.g.
      // `expectReviewRangePairOrder`) by naming convention rather than one-off allowances.
      'jest/expect-expect': ['error', { assertFunctionNames: ['expect', 'expect*'] }],
      'jest/no-disabled-tests': 'error',
      // `no-disabled-tests` covers `.skip`/`xit` only. Jest has no `forbidOnly` equivalent
      // to Playwright's, so a committed `it.only` would silently shrink the CI suite.
      'jest/no-focused-tests': 'error',
      'jest/no-conditional-expect': 'error',
    },
  },

  // K6 load test scripts: console output is the idiomatic logging channel.
  {
    files: ['tests/load/**/*.js'],
    rules: {
      'no-console': 'off',
    },
  },

  // Prettier last: disable all formatting-related rules.
  prettier,

  // Re-enable max-len after prettier (prettier turns it off as a formatting rule).
  {
    files: jsxGlobs,
    rules: {
      'max-len': ['error', { code: 100 }],
    },
  },

  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'src/**/*.js', 'src/**/*.jsx'],
    rules: {
      'no-restricted-imports': restrictedSourceImports([{ group: ['@/features/*/*'] }]),
    },
  },

  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/modules/**', 'src/routes/**', 'src/config/dependency-injection-config.ts'],
    rules: {
      'no-restricted-imports': restrictedSourceImports(sharedSourceImportPatterns),
    },
  },

  {
    files: [
      'src/modules/*/store/**/*.ts',
      'src/modules/*/store/**/*.tsx',
      'src/modules/*/types/**/*.ts',
      'src/modules/*/types/**/*.tsx',
      'src/modules/*/lib/**/*.ts',
      'src/modules/*/lib/**/*.tsx',
      'src/modules/*/hooks/**/*.ts',
      'src/modules/*/hooks/**/*.tsx',
      'src/modules/*/utils/**/*.ts',
      'src/modules/*/utils/**/*.tsx',
      'src/modules/*/config/**/*.ts',
      'src/modules/*/config/**/*.tsx',
      'src/modules/*/components/**/*.ts',
      'src/modules/*/components/**/*.tsx',
    ],
    rules: {
      'no-restricted-imports': restrictedSourceImports([
        featureBarrelImportPattern,
        authPublicApiImportPattern,
        moduleFeatureBarrelImportPattern,
      ]),
    },
  },

  // Issue #109: a module DI composition root (config/di.ts) wires its own module's feature
  // internals into the container, so — like the aggregating root — it must deep-import them
  // (@auth/*, @/modules/*/features/*). ESLint patterns cannot express "own module only", so this
  // override deliberately keeps only the shared @/features/* guard and delegates the
  // module/feature-boundary enforcement to dependency-cruiser: no-feature-internal-imports exempts
  // this file (allowing the own-module deep imports), while no-composition-root-cross-module-imports
  // + no-cross-module-imports still forbid reaching into a sibling module.
  {
    files: ['src/modules/*/config/di.ts'],
    rules: {
      'no-restricted-imports': restrictedSourceImports([featureBarrelImportPattern]),
    },
  },

  ...uiToolkitSeams.map(({ subpath, file }) => ({
    files: [file],
    rules: {
      'no-restricted-imports': restrictedSourceImports(sharedSourceImportPatterns, subpath),
    },
  })),

  // Source (issue #153): the production build ships no polyfills (`output.polyfill: "off"` in
  // config/browser-support.json), so every Web API reachable from `src/` must already exist in
  // the declared browser matrix. compat/compat reads the same package.json `browserslist.production`
  // query that RSBuild transpiles against, which keeps the support promise machine-checked rather
  // than aspirational. A finding means the API is unavailable on a browser we claim to support:
  // use a supported API, or re-decide and raise the floor in config/browser-support.json — never
  // suppress. Note this covers Web/DOM APIs only: SWC down-levels *syntax* from the same query
  // but adds no runtime shims, so a missing ES built-in method is out of scope for both.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['**/*.stories.*', '**/*.test.*', '**/*.spec.*', '**/*.d.ts'],
    plugins: { compat },
    rules: {
      'compat/compat': 'error',
    },
  },
];
