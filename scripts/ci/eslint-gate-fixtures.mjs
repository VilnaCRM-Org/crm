// scripts/ci/eslint-gate-fixtures.mjs
//
// Adversarial coverage for the custom ESLint enforcement selectors in eslint.config.mjs
// (issue #189). Resolves the effective flat-config for representative src paths, runs
// forbidden-pattern fixtures through the RESOLVED rule options + languageOptions (parser and
// parserOptions come from calculateConfigForFile, never hand-built), and enumerates the
// error-severity selector universe so a new selector cannot ship without a must-fail fixture.
//
// Runs in a plain `node` child process (spawned by tests/unit/tooling/eslint-gate-fixtures.test.ts):
// jest.config.ts runs CJS Jest with no --experimental-vm-modules, and ESLint v9 loads the flat
// eslint.config.mjs via a native dynamic import() that fails inside Jest's vm context.
import { ESLint, Linter } from 'eslint';
import classNamingPolicy from '../../config/class-naming-policy.js';
import diCollaboratorPaths from '../../config/di-collaborator-paths.js';
import diCollaboratorRules from '../../config/di-collaborator-policy.js';
import typedBoundaryPolicy from '../../config/typed-boundary-policy.js';
import flatConfig from '../../eslint.config.mjs';

const diCollaboratorPolicy = diCollaboratorRules.withPaths(diCollaboratorPaths);
const eslint = new ESLint({ cwd: process.cwd() });

// One virtual probe per load-bearing src override scope. calculateConfigForFile resolves by
// glob, so the files need not exist — the resolved block is what matters.
const PROBES = {
  logic: 'src/services/__probe__.ts', // non-React logic .ts (no-static #100 + data-testid + type-decl + process.env)
  component: 'src/components/__probe__.tsx', // component (data-testid + type-decl)
  typeOnly: 'src/modules/user/features/auth/types/__probe__.ts', // type-only file (#88 purity)
  hook: 'src/modules/user/features/auth/stores/use-__probe__.ts', // hook — EXEMPT from #100
  env: 'src/config/env/__probe__.ts', // env config (#112 process.env)
  routes: 'src/routes/__probe__.tsx', // route shell (#116 route-object shape)
  routerSite: 'src/routes/routes.tsx', // the ONLY sanctioned createBrowserRouter site (#116)
  localeFormatter: 'src/platform/lib/locale-formatter/__probe__.ts', // the sanctioned Intl boundary (#155)
  restrictedAdapter: 'src/modules/user/lib/apollo/apollo-link-factory.ts', // injectable adapter over Apollo (#130)
  authComponent: 'src/modules/user/features/auth/components/__probe__.tsx', // #128 carve-out: falls to the all-src block
  nonReactLogic: 'src/lib/__probe__.ts', // non-React .ts outside the #130 DI logic globs
  routeComposer: 'src/routes/route-composer.tsx', // route shell carve-out (#116)
};

// Probes that resolve to a code-file block: every one must carry all five TB-1 code selectors
// (issue #332), so a block that loses `typedBoundarySelectors` fails by name. The type-only probe
// is governed by the separate type-file array.
const TB_CODE_PROBES = [
  'logic',
  'component',
  'hook',
  'env',
  'routes',
  'routerSite',
  'localeFormatter',
  'restrictedAdapter',
  'authComponent',
  'nonReactLogic',
  'routeComposer',
];

const TB_CODE = typedBoundaryPolicy.typedBoundarySelectors().map((entry) => entry.selector);
const TB_TYPE_FILE = typedBoundaryPolicy
  .typedBoundaryTypeFileSelectors()
  .map((entry) => entry.selector);

const UI_TOOLKIT_SEAMS = {
  container: 'src/platform/components/ui-container/index.tsx',
  breakpoints: 'src/platform/components/ui-breakpoints/index.ts',
  pinInput: 'src/modules/user/components/ui-pin-input/index.tsx',
};

// Exact selector strings, copied verbatim from the resolved config. The rot-guard compares the
// live universe against the union of fixture `covers`, so any edit to a selector string in
// eslint.config.mjs changes the universe and fails until a fixture is updated to match.
const S = {
  testidJsx: "JSXAttribute[name.name='data-testid']",
  testidProp: "Property[key.value='data-testid']",
  testidPropSig: "TSPropertySignature[key.value='data-testid']",
  staticMethod: 'MethodDefinition[static=true]',
  staticProp: 'PropertyDefinition[static=true]',
  funcDecl: 'Program > FunctionDeclaration',
  exportFuncDecl: 'Program > ExportNamedDeclaration > FunctionDeclaration',
  defaultFuncDecl: 'ExportDefaultDeclaration > FunctionDeclaration',
  arrowConst:
    "Program > VariableDeclaration > VariableDeclarator[init.type='ArrowFunctionExpression'], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type='ArrowFunctionExpression'], ExportDefaultDeclaration > ArrowFunctionExpression",
  funcExprConst:
    "Program > VariableDeclaration > VariableDeclarator[init.type='FunctionExpression'], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type='FunctionExpression'], ExportDefaultDeclaration > FunctionExpression",
  newBehavioralClassInComponent:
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
  interfaceInLogic: 'TSInterfaceDeclaration',
  typeAliasInLogic: 'TSTypeAliasDeclaration',
  processEnv:
    "MemberExpression[object.name='process'][property.name='env'],MemberExpression[object.name='process'][property.value='env']",
  objectLiteralMethod:
    'Program > VariableDeclaration > VariableDeclarator > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], Program > VariableDeclaration > VariableDeclarator > TSAsExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], Program > VariableDeclaration > VariableDeclarator > TSSatisfiesExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > TSAsExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], Program > ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > TSSatisfiesExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], ExportDefaultDeclaration > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], ExportDefaultDeclaration > TSAsExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/], ExportDefaultDeclaration > TSSatisfiesExpression > ObjectExpression > Property[value.type=/^(ArrowFunctionExpression|FunctionExpression)$/]',
  intlToLocaleName:
    'CallExpression[callee.property.name=/^toLocale(String|DateString|TimeString)$/]',
  intlToLocaleComputed:
    'CallExpression[callee.property.value=/^toLocale(String|DateString|TimeString)$/]',
  intlMember: "MemberExpression[object.name='Intl']",
  varInType: 'VariableDeclaration:not([declare=true])',
  funcInType: 'FunctionDeclaration:not([declare=true])',
  classInType: 'ClassDeclaration:not([declare=true])',
  enumInType: 'TSEnumDeclaration:not([declare=true])',
  stmtInType:
    'ExpressionStatement, IfStatement, ForStatement, ForInStatement, ForOfStatement, WhileStatement, DoWhileStatement, SwitchStatement, TryStatement, ThrowStatement, WithStatement, LabeledStatement, DebuggerStatement',
  defaultExportInType: 'ExportDefaultDeclaration > *:not(TSInterfaceDeclaration)',
  // The two issue #130 selectors are BUILT by config/di-collaborator-policy.js (that module is
  // the single source of truth both eslint.config.mjs and .dependency-cruiser.js read), so they
  // are derived here rather than transcribed — a transcript of a generated string would only
  // pin the transcription. Their construction is separately pinned against a real `Linter` in
  // tests/unit/tooling/di-collaborator-gate.test.ts; the fixtures below prove they fire.
  collaboratorProject: diCollaboratorPolicy.collaboratorSelectors()[0].selector,
  collaboratorLibrary: diCollaboratorPolicy.collaboratorSelectors()[1].selector,
  // The three issue #129 selectors are likewise BUILT by config/class-naming-policy.js (the
  // single source of truth the CLAUDE.md table is pinned against), so they are derived here
  // too; tests/unit/tooling/class-naming-gate.test.ts pins their construction.
  unnamedClass: classNamingPolicy.classNamingSelectors()[0].selector,
  bannedClassSuffix: classNamingPolicy.classNamingSelectors()[1].selector,
  bareServiceClass: classNamingPolicy.classNamingSelectors()[2].selector,
  unsuffixedClass: classNamingPolicy.classNamingSelectors()[3].selector,
  // issue #116 — Suspense fallbacks, router construction, and route-object shape.
  suspenseNullishFallback:
    'JSXAttribute[name.name="fallback"][value=null], ' +
    'JSXAttribute[name.name="fallback"] > Literal[value=""], ' +
    'JSXAttribute[name.name="fallback"] > JSXExpressionContainer > ' +
    ':matches(Literal[raw="null"], Identifier[name="undefined"], Literal[value=false], ' +
    'Literal[value=true], Literal[value=""])',
  suspenseWithoutFallback:
    'JSXOpeningElement:matches([name.name="Suspense"], [name.property.name="Suspense"])' +
    ':not(:has(JSXAttribute[name.name="fallback"]))',
  routerFactoryImport:
    'ImportDeclaration[source.value="react-router"] > ' +
    'ImportSpecifier[imported.name=/^create(Browser|Hash|Memory)Router$/]',
  routerNamespaceImport:
    'ImportDeclaration[source.value="react-router"] > ImportNamespaceSpecifier',
  routeObjectWithoutErrorElement:
    'ObjectExpression:has(> Property:matches([key.name="element"], [key.value="element"]))' +
    ':not(:has(> Property:matches([key.name="errorElement"], [key.value="errorElement"])))',
  useSyncExternalStoreImport:
    'ImportDeclaration[source.value="react"] > ' +
    'ImportSpecifier[imported.name="useSyncExternalStore"]',
  useSyncExternalStoreMember:
    'MemberExpression:matches([computed=false][property.name="useSyncExternalStore"], ' +
    '[computed=true][property.value="useSyncExternalStore"])',
  useSyncExternalStoreDestructured:
    'ObjectPattern > Property:matches([key.name="useSyncExternalStore"], ' +
    '[key.value="useSyncExternalStore"])',
  // issue #332 (TB-1) — BUILT by config/typed-boundary-policy.js like the #129 and #130
  // selectors; tests/unit/config/eslint-policy.test.ts pins their wiring per block.
  tbObject: TB_CODE[0],
  tbTuple: TB_CODE[1],
  tbArray: TB_CODE[2],
  tbCatchAll: TB_CODE[3],
  tbDerived: TB_CODE[4],
  tbTypeObject: TB_TYPE_FILE[0],
  tbTypeTuple: TB_TYPE_FILE[1],
  tbTypeArray: TB_TYPE_FILE[2],
  tbTypeCatchAll: TB_TYPE_FILE[3],
  tbTypeDerived: TB_TYPE_FILE[4],
};

// Must-FAIL fixtures — one per error-severity selector string in the src scopes, covering the
// adversarial variants human review had to catch by hand (statics, generators, default-export
// functions, top-level arrow/function-expression consts, data-testid as JSXAttribute AND as a
// prop-type signature, interface/type declarations in logic files, runtime in type-only files,
// process.env access, and the #107 deep cross-boundary import). Must-PASS fixtures pin the
// sanctioned exemptions (use-* hooks, static members in .tsx error boundaries).
const FIXTURES = [
  // data-testid ban (#90)
  {
    id: 'jsx-data-testid',
    file: PROBES.component,
    code: 'const A = () => <div data-testid="x" />;',
    covers: [S.testidJsx],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #90',
  },
  {
    id: 'obj-data-testid',
    file: PROBES.logic,
    code: "const o = { 'data-testid': 'x' };",
    covers: [S.testidProp],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #90',
  },
  {
    id: 'propsig-data-testid',
    file: PROBES.typeOnly,
    code: "export interface P { 'data-testid': string }",
    covers: [S.testidPropSig],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #90',
  },
  // no-static / no-free-function (#100)
  {
    id: 'static-method',
    file: PROBES.logic,
    code: 'class C { static m(): void {} }',
    covers: [S.staticMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'static-prop',
    file: PROBES.logic,
    code: 'class C { static x = 1; }',
    covers: [S.staticProp],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'func-decl',
    file: PROBES.logic,
    code: 'function f(): void {}',
    covers: [S.funcDecl],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'export-func-decl',
    file: PROBES.logic,
    code: 'export function g(): void {}',
    covers: [S.exportFuncDecl],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'default-generator',
    file: PROBES.logic,
    code: 'export default function* h(): Generator<number> { yield 1; }',
    covers: [S.defaultFuncDecl],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  // S.arrowConst is a 3-alternative comma-separated selector; one fixture per branch so a
  // broken alternative cannot pass unnoticed (plain top-level const, export const, default export).
  {
    id: 'arrow-const-plain',
    file: PROBES.logic,
    code: 'const a = (): void => {};',
    covers: [S.arrowConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'arrow-const-export',
    file: PROBES.logic,
    code: 'export const a = (): void => {};',
    covers: [S.arrowConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'arrow-default-export',
    file: PROBES.logic,
    code: 'export default (): void => {};',
    covers: [S.arrowConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  // S.funcExprConst is likewise a 3-alternative selector: plain const, export const, and a
  // default-exported function EXPRESSION. The expression branch needs parentheses — a bare
  // `export default function () {}` parses as a FunctionDeclaration (covered by S.defaultFuncDecl,
  // the `default-generator` fixture), not a FunctionExpression.
  {
    id: 'funcexpr-const-plain',
    file: PROBES.logic,
    code: 'const b = function (): void {};',
    covers: [S.funcExprConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'funcexpr-const-export',
    file: PROBES.logic,
    code: 'export const b = function (): void {};',
    covers: [S.funcExprConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  {
    id: 'funcexpr-default-export',
    file: PROBES.logic,
    code: 'export default (function (): void {});',
    covers: [S.funcExprConst],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #100',
  },
  // component DI bridge (#128) — the React-layer counterpart of the #100 bans above. The
  // built-in-constructor allowlist is proven separately, on real carve-out paths, by
  // tests/unit/tooling/component-di-gate.test.ts; this fixture pins the selector into the
  // rot-guard universe so it cannot be deleted from eslint.config.mjs unnoticed.
  // class-naming convention (#129): a banned grab-bag suffix, a domain-less Service, a class
  // with no approved suffix, and the class-expression spelling of each ban; the abstract
  // `Base*` superclass carve-out and an approved suffix stay clean.
  {
    id: 'class-banned-suffix',
    file: PROBES.logic,
    code: 'class AuthManager { run(): void {} }',
    covers: [S.bannedClassSuffix, S.unsuffixedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-expression-banned-suffix',
    file: PROBES.logic,
    code: 'const helper = class ErrorHelper { run(): void {} };',
    covers: [S.bannedClassSuffix, S.unsuffixedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-bare-service',
    file: PROBES.logic,
    code: 'class Service { run(): void {} }',
    covers: [S.bareServiceClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-app-service',
    file: PROBES.logic,
    code: 'export default class AppService { run(): void {} }',
    covers: [S.bareServiceClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-without-approved-suffix',
    file: PROBES.logic,
    code: 'class LoginThing { run(): void {} }',
    covers: [S.unsuffixedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-unnamed-default-export',
    file: PROBES.logic,
    code: 'export default class { run(): void {} }',
    covers: [S.unnamedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-unnamed-expression',
    file: PROBES.logic,
    code: 'const anonymous = class { run(): void {} };',
    covers: [S.unnamedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'class-bare-approved-suffix',
    file: PROBES.logic,
    code: 'class Repository { run(): void {} }',
    covers: [S.unsuffixedClass],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #129',
  },
  {
    id: 'abstract-base-superclass-exempt',
    file: PROBES.logic,
    code: 'abstract class BaseThing { abstract run(): void; }',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'class-with-approved-suffix',
    file: PROBES.logic,
    code: 'class LoginResponseMapper { map(r: string): string { return r; } }',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'new-behavioral-class-in-component',
    file: PROBES.component,
    code: 'class Thing { run(): string { return "x"; } }\nconst A = () => <div>{new Thing().run()}</div>;',
    covers: [S.newBehavioralClassInComponent],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #128',
  },
  // type declarations in logic files (#88)
  {
    id: 'interface-in-logic',
    file: PROBES.logic,
    code: 'interface I { a: string }',
    covers: [S.interfaceInLogic],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  {
    id: 'typealias-in-logic',
    file: PROBES.logic,
    code: 'type T = string;',
    covers: [S.typeAliasInLogic],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  // process.env ban (#112) — a 2-alternative selector; both branches get a fixture. Computed
  // access (`process['env']`) is the adversarial variant that once bypassed the dot-only gate.
  {
    id: 'process-env-dot',
    file: PROBES.logic,
    code: 'const e = process.env;',
    covers: [S.processEnv],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #112',
  },
  {
    id: 'process-env-computed',
    file: PROBES.logic,
    code: "const e = process['env'];",
    covers: [S.processEnv],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #112',
  },
  // type-only-file purity (#88)
  {
    id: 'var-in-type',
    file: PROBES.typeOnly,
    code: 'const x = 1;',
    covers: [S.varInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  {
    id: 'func-in-type',
    file: PROBES.typeOnly,
    code: 'function f() {}',
    covers: [S.funcInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  {
    id: 'class-in-type',
    file: PROBES.typeOnly,
    code: 'class C {}',
    covers: [S.classInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  {
    id: 'enum-in-type',
    file: PROBES.typeOnly,
    code: 'enum E { A }',
    covers: [S.enumInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  // S.stmtInType bans 13 homogeneous statement node types in one selector. One representative
  // (IfStatement) proves the selector is wired; a per-branch fixture for every type is not
  // feasible — `WithStatement` is a hard SyntaxError in a strict ES module, so it cannot be
  // exercised through the parser at all.
  {
    id: 'statement-in-type',
    file: PROBES.typeOnly,
    code: 'if (globalThis) { /* runtime */ }',
    covers: [S.stmtInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  {
    id: 'default-export-in-type',
    file: PROBES.typeOnly,
    code: 'export default 1;',
    covers: [S.defaultExportInType],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #88',
  },
  // top-level object-literal methods (#180) — the "wrap your free functions in an object"
  // evasion of the #89/#100 no-static/no-free-function gate. Method shorthand parses as a
  // `FunctionExpression`-valued Property, which is the branch the selector union targets.
  // The selector unions 3 roots x 3 holders; one fixture per branch, as with S.arrowConst.
  {
    id: 'object-literal-method-const',
    file: PROBES.logic,
    code: 'const o = { map(r: string): string { return r; } };',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-const-as',
    file: PROBES.logic,
    code: 'const o = { map(r: string): string { return r; } } as const;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-const-satisfies',
    file: PROBES.logic,
    code: 'const o = { map(r: string): string { return r; } } satisfies object;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-export',
    file: PROBES.logic,
    code: 'export const o = { map(r: string): string { return r; } };',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-export-as',
    file: PROBES.logic,
    code: 'export const o = { map(r: string): string { return r; } } as const;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-export-satisfies',
    file: PROBES.logic,
    code: 'export const o = { map(r: string): string { return r; } } satisfies object;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method',
    file: PROBES.logic,
    code: 'export default { map(r: string): string { return r; } };',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-default-as',
    file: PROBES.logic,
    code: 'export default { map(r: string): string { return r; } } as const;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  {
    id: 'object-literal-method-default-satisfies',
    file: PROBES.logic,
    code: 'export default { map(r: string): string { return r; } } satisfies object;',
    covers: [S.objectLiteralMethod],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issues #89/#100/#180',
  },
  // raw Intl / toLocale* ban (#155) — one fixture per selector: plain member call, computed
  // member call (a Literal `property` carries `value`, never `name`), and `Intl.*` access.
  {
    id: 'raw-tolocale-call',
    file: PROBES.logic,
    code: 'const s = new Date().toLocaleDateString();',
    covers: [S.intlToLocaleName],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #155',
  },
  {
    id: 'raw-tolocale-computed-call',
    file: PROBES.logic,
    code: "const s = new Date()['toLocaleString']();",
    covers: [S.intlToLocaleComputed],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #155',
  },
  {
    id: 'raw-intl-member',
    file: PROBES.logic,
    code: 'const f = Intl.NumberFormat;',
    covers: [S.intlMember],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #155',
  },
  // module/feature public-API boundary (#107) — deep cross-boundary import
  {
    id: 'deep-auth-import',
    file: PROBES.component,
    code: "import { LoginAPI } from '@auth/repositories/login-api';\nconst A = () => <div>{String(LoginAPI)}</div>;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: '',
  },
  {
    id: 'ui-toolkit-root-barrel',
    file: PROBES.component,
    code: "import UiKit from '@vilnacrm/ui-toolkit';\nconst A = () => <div>{String(UiKit)}</div>;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-stylesheet',
    file: PROBES.component,
    code: "import '@vilnacrm/ui-toolkit/styles.css';",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-colour-theme',
    file: PROBES.logic,
    code: "import { websiteColorTheme } from '@vilnacrm/ui-toolkit/ui-color-theme';\nexport { websiteColorTheme };",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-unadopted-subpath',
    file: PROBES.component,
    code: "import UiAddButton from '@vilnacrm/ui-toolkit/ui-add-button';\nconst A = () => <UiAddButton />;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-adopted-subpath-outside-seam',
    file: PROBES.routes,
    code: "import UiContainer from '@vilnacrm/ui-toolkit/ui-container';\nconst A = () => <UiContainer />;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-subpath-in-feature-hook',
    file: PROBES.hook,
    code: "import UiTypography from '@vilnacrm/ui-toolkit/ui-typography';\nexport default UiTypography;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-pin-input-outside-seam',
    file: PROBES.component,
    code: "import UiPinInput from '@vilnacrm/ui-toolkit/ui-pin-input';\nconst A = () => <UiPinInput />;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-pin-input-seam-own-subpath',
    file: UI_TOOLKIT_SEAMS.pinInput,
    code: "import UiPinInput from '@vilnacrm/ui-toolkit/ui-pin-input';\nexport default UiPinInput;",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-imports',
    tag: '',
  },
  {
    id: 'ui-toolkit-pin-input-seam-foreign-subpath',
    file: UI_TOOLKIT_SEAMS.pinInput,
    code: "import UiTypography from '@vilnacrm/ui-toolkit/ui-typography';\nexport default UiTypography;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-seam-foreign-subpath',
    file: UI_TOOLKIT_SEAMS.container,
    code: "import UiTypography from '@vilnacrm/ui-toolkit/ui-typography';\nexport default UiTypography;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-seam-own-subpath',
    file: UI_TOOLKIT_SEAMS.container,
    code: "import UiContainer from '@vilnacrm/ui-toolkit/ui-container';\nexport default UiContainer;",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-imports',
    tag: '',
  },
  {
    id: 'ui-toolkit-seam-named-import',
    file: UI_TOOLKIT_SEAMS.container,
    code: "import UiContainer, { UiContainerInternals } from '@vilnacrm/ui-toolkit/ui-container';\nexport default [UiContainer, UiContainerInternals];",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-breakpoints-default',
    file: UI_TOOLKIT_SEAMS.breakpoints,
    code: "import websiteBreakpoints from '@vilnacrm/ui-toolkit/ui-breakpoints';\nexport default websiteBreakpoints;",
    covers: [],
    expect: 'fail',
    rule: 'no-restricted-imports',
    tag: 'docs/ui-toolkit.md',
  },
  {
    id: 'ui-toolkit-breakpoints-named',
    file: UI_TOOLKIT_SEAMS.breakpoints,
    code: "import { crmBreakpointsTheme } from '@vilnacrm/ui-toolkit/ui-breakpoints';\nexport default crmBreakpointsTheme;",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-imports',
    tag: '',
  },
  // DI collaborator ban (#130) — a logic class may not value-import a project collaborator or
  // a behavioral library; `import type` and the policy allowlists stay clean.
  {
    id: 'collaborator-project-value-import',
    file: PROBES.logic,
    code: "import loginApi from './login-api';\nexport { loginApi };",
    covers: [S.collaboratorProject],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-library-value-import',
    file: PROBES.logic,
    code: "import { gql } from '@apollo/client';\nexport { gql };",
    covers: [S.collaboratorLibrary],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  // The runtime-import union has four alternatives (default, namespace, non-type named,
  // no-specifier side effect). One fixture per alternative, on each selector, so a partial
  // regression in `RUNTIME_IMPORT_SHAPES` cannot leave the gate silently passing.
  {
    id: 'collaborator-project-namespace-import',
    file: PROBES.logic,
    code: "import * as loginApi from './login-api';\nexport { loginApi };",
    covers: [S.collaboratorProject],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-project-side-effect-import',
    file: PROBES.logic,
    code: "import './login-api';",
    covers: [S.collaboratorProject],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-project-named-import',
    file: PROBES.logic,
    code: "import { loginApi } from './login-api';\nexport { loginApi };",
    covers: [S.collaboratorProject],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-library-namespace-import',
    file: PROBES.logic,
    code: "import * as apollo from '@apollo/client';\nexport { apollo };",
    covers: [S.collaboratorLibrary],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-library-side-effect-import',
    file: PROBES.logic,
    code: "import '@apollo/client';",
    covers: [S.collaboratorLibrary],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  {
    id: 'collaborator-library-default-import',
    file: PROBES.logic,
    code: "import apollo from '@apollo/client';\nexport { apollo };",
    covers: [S.collaboratorLibrary],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #130',
  },
  // Suspense fallback (#116) — S.suspenseNullishFallback is a 4-alternative `:matches`; one
  // fixture per literal shape so a dropped alternative cannot pass unnoticed.
  {
    id: 'suspense-fallback-null',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={null}><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-undefined',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={undefined}><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-false',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={false}><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-empty-string',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={""}><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-boolean-shorthand',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-empty-string-attribute',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback=""><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'suspense-fallback-true',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={true}><b /></Suspense>;',
    covers: [S.suspenseNullishFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  // S.suspenseWithoutFallback is a 2-alternative `:matches` on the element name: the bare
  // `<Suspense>` and the namespaced `<React.Suspense>` spelling each get a fixture.
  {
    id: 'suspense-without-fallback',
    file: PROBES.component,
    code: 'const A = () => <Suspense><b /></Suspense>;',
    covers: [S.suspenseWithoutFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'react-suspense-without-fallback',
    file: PROBES.component,
    code: 'const A = () => <React.Suspense><b /></React.Suspense>;',
    covers: [S.suspenseWithoutFallback],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  // Router construction (#116) — the named-factory import and the namespace-import evasion, on
  // BOTH the component scope and the logic `.ts` scope, since a router built in a plain module
  // would otherwise pass (flat config replaces `no-restricted-syntax` per block).
  {
    id: 'router-factory-import-component',
    file: PROBES.component,
    code: "import { createBrowserRouter } from 'react-router';\nexport default createBrowserRouter([]);",
    covers: [S.routerFactoryImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'router-factory-import-logic',
    file: PROBES.logic,
    code: "import { createMemoryRouter } from 'react-router';\nexport default createMemoryRouter([]);",
    covers: [S.routerFactoryImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'router-namespace-import-component',
    file: PROBES.component,
    code: "import * as RR from 'react-router';\nexport default RR.createBrowserRouter([]);",
    covers: [S.routerNamespaceImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'router-namespace-import-logic',
    file: PROBES.logic,
    code: "import * as RR from 'react-router';\nexport default RR.createHashRouter([]);",
    covers: [S.routerNamespaceImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  // Route-object shape (#116) — a literal in the route shell that renders an `element` without
  // its own `errorElement`; the nested child carries one to prove the `:has(> …)` child
  // combinator does not let a descendant's errorElement satisfy the parent.
  {
    id: 'route-object-without-error-element',
    file: PROBES.routes,
    code: 'const r = { path: "/", element: <A />, children: [{ index: true, element: <B />, errorElement: <E /> }] };',
    covers: [S.routeObjectWithoutErrorElement],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'route-object-without-error-element-quoted-key',
    file: PROBES.routes,
    code: 'const r = { "path": "/", "element": <A /> };',
    covers: [S.routeObjectWithoutErrorElement],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #116',
  },
  {
    id: 'route-object-with-quoted-error-element-exempt',
    file: PROBES.routes,
    code: 'const r = { path: "/", element: <A />, "errorElement": <E /> };',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  // Must-PASS exemptions
  {
    id: 'router-factory-import-routes-site-exempt',
    file: PROBES.routerSite,
    code: "import { createBrowserRouter } from 'react-router';\nexport default createBrowserRouter([]);",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  // Client-state primitive (#110, #334, ADR-002) — a Zustand store in a hook passes, and a
  // hand-rolled useSyncExternalStore subscription (named import, aliased import, React.member)
  // fails in a component, a logic file and a hook alike; no file is exempt.
  {
    id: 'zustand-create-hook-allowed',
    file: PROBES.hook,
    code: "import { create } from 'zustand';\nconst useCounterStore = create<{ count: number }>()(() => ({ count: 0 }));\nexport default useCounterStore;",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: 'issue #334',
  },
  {
    id: 'use-sync-external-store-import-hook',
    file: PROBES.hook,
    code: "import { useSyncExternalStore } from 'react';\nexport default function useX() { return useSyncExternalStore(() => () => {}, () => 1); }",
    covers: [S.useSyncExternalStoreImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'use-sync-external-store-aliased-import-component',
    file: PROBES.component,
    code: "import { useSyncExternalStore as useStore } from 'react';\nexport default function X() { return useStore(() => () => {}, () => 1); }",
    covers: [S.useSyncExternalStoreImport],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'use-sync-external-store-member-logic',
    file: PROBES.logic,
    code: "import React from 'react';\nexport default class ThingSelectors { public read(): number { return React.useSyncExternalStore(() => () => {}, () => 1); } }",
    covers: [S.useSyncExternalStoreMember],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'use-sync-external-store-computed-member-component',
    file: PROBES.component,
    code: "import React from 'react';\nexport default function X() { return React['useSyncExternalStore'](() => () => {}, () => 1); }",
    covers: [S.useSyncExternalStoreMember],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'use-sync-external-store-destructured-hook',
    file: PROBES.hook,
    code: "import React from 'react';\nconst { useSyncExternalStore: subscribe } = React;\nexport default function useX() { return subscribe(() => () => {}, () => 1); }",
    covers: [S.useSyncExternalStoreDestructured],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'use-sync-external-store-computed-destructured-component',
    file: PROBES.component,
    code: "import React from 'react';\nconst { ['useSyncExternalStore']: subscribe } = React;\nexport default function X() { return subscribe(() => () => {}, () => 1); }",
    covers: [S.useSyncExternalStoreDestructured],
    expect: 'fail',
    rule: 'no-restricted-syntax',
    tag: 'issue #110',
  },
  {
    id: 'route-object-with-error-element-exempt',
    file: PROBES.routes,
    code: 'const r = { path: "/", element: <A />, errorElement: <E />, children: [{ index: true, element: <B />, errorElement: <E /> }] };',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'suspense-with-fallback-exempt',
    file: PROBES.component,
    code: 'const A = () => <Suspense fallback={<Spinner />}><b /></Suspense>;',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'hook-arrow-const-exempt',
    file: PROBES.hook,
    code: 'export const useX = (): void => {};',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'tsx-static-error-boundary-exempt',
    file: PROBES.component,
    code: 'class EB { static getDerivedStateFromError() { return {}; } }',
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'collaborator-type-import-exempt',
    file: PROBES.logic,
    code: "import type LoginApi from './login-api';",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
  {
    id: 'collaborator-di-mechanism-exempt',
    file: PROBES.logic,
    code: "import { injectable } from 'tsyringe';\nimport TOKENS from './tokens';",
    covers: [],
    expect: 'pass',
    rule: 'no-restricted-syntax',
    tag: '',
  },
];

// TB-1 (issue #332). Code entries run on the logic, hook and component probes; the
// type-file entries on the type-only probe. A tag of `TB-1 (x)` pins the entry that fired, so a
// fixture cannot pass because a sibling entry reported the same node.
const tbFail = (id, file, code, covers, tag) => ({
  id: `tb1-${id}`,
  file,
  code,
  covers: [covers],
  expect: 'fail',
  rule: 'no-restricted-syntax',
  tag,
});
const tbPass = (id, file, code) => ({
  id: `tb1-${id}`,
  file,
  code,
  covers: [],
  expect: 'pass',
  rule: 'no-restricted-syntax',
  tag: '',
});

const TB_FIXTURES = [
  // (a) anonymous objects at a code boundary: parameter, return, property, hook, component
  tbFail(
    'object-method-param',
    PROBES.logic,
    'class ToastMapper { public map(a: { x: string }): void {} }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-method-return',
    PROBES.logic,
    'class ToastMapper { public map(): Promise<{ x: string }> { return Promise.resolve({ x: "" }); } }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-constructor-parameter-property',
    PROBES.logic,
    'class ToastMapper { constructor(private readonly deps: { x: string }) {} }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-class-property',
    PROBES.logic,
    'class ToastMapper { public readonly state: { x: string } = { x: "" }; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-hook-return',
    PROBES.hook,
    'export function useX(): { x: string } { return { x: "" }; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-component-props',
    PROBES.component,
    'export default function Panel(props: { x: string }): null { return null; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-component-destructured',
    PROBES.component,
    'export default function Panel({ x }: { x: string }): null { return x ? null : null; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'object-defaulted-and-rest-params',
    PROBES.hook,
    'export function useX(a: { x: string } = { x: "" }, ...rest: { y: string }[]): void {}',
    S.tbObject,
    'TB-1 (a)'
  ),
  // the three verification-F8 shapes: a component or function exported later, a class arrow property
  tbFail(
    'f8-component-exported-later',
    PROBES.component,
    'const Panel = ({ x }: { x: string }): null => (x ? null : null);\nexport default Panel;',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'f8-function-exported-later',
    PROBES.hook,
    'function useX(a: { x: string }): void {}\nexport default useX;',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'f8-class-arrow-property',
    PROBES.logic,
    'class ToastMapper { public map = (a: { x: string }): void => {}; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'function-expression-hook-exported-later',
    PROBES.hook,
    'const useX = function (a: { x: string }): void {};\nexport default useX;',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'function-expression-component-props',
    PROBES.component,
    'export const Panel = function ({ x }: { x: string }): null { return x ? null : null; };',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'function-expression-class-property',
    PROBES.logic,
    'class ToastMapper { public map = function (a: { x: string }): void {}; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  // (b) tuples
  tbFail(
    'tuple-return',
    PROBES.logic,
    'class ToastMapper { public pair(): [string, number] { return ["", 1]; } }',
    S.tbTuple,
    'TB-1 (b)'
  ),
  tbFail(
    'tuple-array-pattern-param',
    PROBES.hook,
    'export function useX([x]: [string]): string { return x; }',
    S.tbTuple,
    'TB-1 (b)'
  ),
  tbFail(
    'object-defaulted-destructured-param',
    PROBES.hook,
    'export function useX({ x }: { x: string } = { x: "" }): string { return x; }',
    S.tbObject,
    'TB-1 (a)'
  ),
  tbFail(
    'tuple-hook-return',
    PROBES.hook,
    'export function useX(): [string, number] { return ["", 1]; }',
    S.tbTuple,
    'TB-1 (b)'
  ),
  // (c) bare arrays
  tbFail(
    'array-return',
    PROBES.logic,
    'class ToastMapper { public all(): string[] { return []; } }',
    S.tbArray,
    'TB-1 (c)'
  ),
  tbFail(
    'array-readonly-generic-param',
    PROBES.logic,
    'class ToastMapper { public take(items: ReadonlyArray<string>): void {} }',
    S.tbArray,
    'TB-1 (c)'
  ),
  tbFail(
    'array-generic-return',
    PROBES.logic,
    'class ToastMapper { public all(): Array<string> { return []; } }',
    S.tbArray,
    'TB-1 (c)'
  ),
  tbFail(
    'array-nested-in-promise',
    PROBES.logic,
    'class ToastMapper { public all(): Promise<readonly string[]> { return Promise.resolve([]); } }',
    S.tbArray,
    'TB-1 (c)'
  ),
  tbFail(
    'array-hook-parameter',
    PROBES.hook,
    'export function useX(items: readonly string[]): void {}',
    S.tbArray,
    'TB-1 (c)'
  ),
  tbFail(
    'array-component-prop',
    PROBES.component,
    'export default function Panel(props: string[]): null { return null; }',
    S.tbArray,
    'TB-1 (c)'
  ),
  // (d) catch-all payloads: object, Record, and an unknown return or property
  tbFail(
    'catch-all-object-param',
    PROBES.logic,
    'class ToastMapper { public take(value: object): void {} }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-record-return',
    PROBES.logic,
    'class ToastMapper { public all(): Record<string, string> { return {}; } }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-unknown-return',
    PROBES.logic,
    'class ToastMapper { public read(): unknown { return null; } }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-unknown-property',
    PROBES.logic,
    'class ToastMapper { public readonly payload: unknown = null; }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-hook-record',
    PROBES.hook,
    'export function useX(): Record<string, string> { return {}; }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-any-return',
    PROBES.logic,
    'class ToastMapper { public read(): Promise<any> { return Promise.resolve(null); } }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-mapped-string-param',
    PROBES.logic,
    'class ToastMapper { public take(headers: { readonly [name in string]: string }): void {} }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'catch-all-mapped-union-param',
    PROBES.logic,
    'class ToastMapper { public take(headers: { readonly [name in string | number]: string }): void {} }',
    S.tbCatchAll,
    'TB-1 (d)'
  ),
  // (e) inline derived types
  tbFail(
    'derived-partial-param',
    PROBES.logic,
    'import type { Toast } from "./toast";\nclass ToastMapper { public patch(a: Partial<Toast>): void {} }',
    S.tbDerived,
    'TB-1 (e)'
  ),
  tbFail(
    'derived-omit-return',
    PROBES.logic,
    'import type { Toast } from "./toast";\nclass ToastMapper { public draft(): Omit<Toast, "id"> { throw new Error(); } }',
    S.tbDerived,
    'TB-1 (e)'
  ),
  tbFail(
    'derived-pick-component',
    PROBES.component,
    'import type { Toast } from "./toast";\nexport default function Panel(props: Pick<Toast, "id">): null { return null; }',
    S.tbDerived,
    'TB-1 (e)'
  ),
  // type-only files: nested literals, tuples, arrays of non-named elements, catch-alls, derivations
  tbFail(
    'type-file-nested-literal-in-interface',
    PROBES.typeOnly,
    'export interface Toast { meta: { x: string } }',
    S.tbTypeObject,
    'TB-1 (a)'
  ),
  tbFail(
    'type-file-literal-union-member',
    PROBES.typeOnly,
    'export type Outcome = { kind: "sent" } | { kind: "failed" };',
    S.tbTypeObject,
    'TB-1 (a)'
  ),
  tbFail(
    'type-file-default-interface-nested-literal',
    PROBES.typeOnly,
    'export default interface Toast { meta: { x: string } }',
    S.tbTypeObject,
    'TB-1 (a)'
  ),
  tbFail(
    'type-file-tuple',
    PROBES.typeOnly,
    'export interface Toast { pair: [string, number] }',
    S.tbTypeTuple,
    'TB-1 (b)'
  ),
  tbFail(
    'type-file-primitive-array',
    PROBES.typeOnly,
    'export interface Toast { tags: readonly string[] }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-nested-array',
    PROBES.typeOnly,
    'export interface Toast { rows: readonly Row[][] }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-method-array',
    PROBES.typeOnly,
    'export interface ToastRepository { list(): Promise<readonly Toast[]>; }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-callback-array',
    PROBES.typeOnly,
    'export interface Toast { onLoad: (items: Toast[]) => void }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-call-signature-array',
    PROBES.typeOnly,
    'export interface ToastSource { (): Toast[]; }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-local-alias-exported-later',
    PROBES.typeOnly,
    'type Outcome = Sent | { kind: "failed" };\nexport type { Outcome };',
    S.tbTypeObject,
    'TB-1 (a)'
  ),
  tbFail(
    'type-file-alias-array',
    PROBES.typeOnly,
    'export type ToastList = readonly Toast[];',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-array-generic',
    PROBES.typeOnly,
    'export interface Toast { all: ReadonlyArray<Toast> }',
    S.tbTypeArray,
    'TB-1 (c)'
  ),
  tbFail(
    'type-file-record',
    PROBES.typeOnly,
    'export interface Toast { bag: Record<string, string> }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-index-signature',
    PROBES.typeOnly,
    'export interface Toast { [key: string]: string }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-object-keyword',
    PROBES.typeOnly,
    'export interface Toast { payload: object }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-unknown-member',
    PROBES.typeOnly,
    'export interface Toast { payload: unknown }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-any-member',
    PROBES.typeOnly,
    'export interface Toast { payload: any }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-mapped-string-alias',
    PROBES.typeOnly,
    'export type RequestHeaders = { readonly [name in string]: string };',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-mapped-union-alias',
    PROBES.typeOnly,
    'export type RequestHeaders = { readonly [name in number | symbol]: string };',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-method-unknown-return',
    PROBES.typeOnly,
    'export interface ErrorParser { parse(): unknown; }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-call-signature-unknown-return',
    PROBES.typeOnly,
    'export interface ErrorReader { (): Promise<unknown>; }',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-unknown-alias',
    PROBES.typeOnly,
    'export type Payload = unknown;',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-unknown-in-alias-generic',
    PROBES.typeOnly,
    'export type Payload = Promise<unknown>;',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-callback-alias-unknown-return',
    PROBES.typeOnly,
    'export type PayloadReader = () => unknown;',
    S.tbTypeCatchAll,
    'TB-1 (d)'
  ),
  tbFail(
    'type-file-derived-in-interface',
    PROBES.typeOnly,
    'export interface Toast { draft: Omit<Item, "id"> }',
    S.tbTypeDerived,
    'TB-1 (e)'
  ),
  tbFail(
    'type-file-derived-in-union',
    PROBES.typeOnly,
    'export type Toast = Item | Partial<Other>;',
    S.tbTypeDerived,
    'TB-1 (e)'
  ),
  // must-pass controls: the sanctioned spellings TB-1 leaves open
  tbPass(
    'control-named-collection-interface',
    PROBES.typeOnly,
    'export interface RecoveryCode { readonly value: string }\nexport interface RecoveryCodeSet { readonly items: readonly RecoveryCode[] }'
  ),
  tbPass(
    'control-private-method-literal',
    PROBES.logic,
    'class ToastMapper { private map(a: { a: string }): void {} public run(): void { this.map({ a: "" }); } }'
  ),
  tbPass(
    'control-hash-private-arrow-property',
    PROBES.logic,
    'class ToastMapper { #map = (a: { a: string }): void => {}; public run(): void { this.#map({ a: "" }); } }'
  ),
  tbPass(
    'control-unknown-narrowing-parameter',
    PROBES.logic,
    'class ErrorNormalizer { public normalize(error: unknown): string { return String(error); } }'
  ),
  tbPass(
    'control-interface-narrowing-parameter',
    PROBES.typeOnly,
    'import type { ParsedError } from "./parsed-error";\nexport interface ErrorParser { parse(error: unknown): ParsedError; }'
  ),
  tbPass(
    'control-callback-alias-unknown-parameter',
    PROBES.typeOnly,
    'export type ErrorPredicate = (error: unknown) => boolean;'
  ),
  tbPass(
    'control-nullable-callback-alias-unknown-parameter',
    PROBES.typeOnly,
    'export type ErrorPredicate = ((error: unknown) => boolean) | null;'
  ),
  tbPass(
    'control-alias-type-parameter-default',
    PROBES.typeOnly,
    'import type { Wrapper } from "./wrapper";\nexport type Box<T = unknown> = Wrapper<T>;'
  ),
  tbPass(
    'control-callback-type-parameter-default',
    PROBES.typeOnly,
    'export type Factory = <T = unknown>(value: T) => T;'
  ),
  tbPass(
    'control-mapped-type-over-named-keys',
    PROBES.typeOnly,
    'import type { FeatureFlag } from "./feature-flag";\nexport type FlagValues = { readonly [flag in FeatureFlag]: boolean };'
  ),
  tbPass(
    'control-mapped-type-over-literal-keys',
    PROBES.typeOnly,
    'export type FlagValues = { readonly [flag in "a" | "b"]: boolean };'
  ),
  tbPass(
    'control-error-and-cause-members',
    PROBES.typeOnly,
    'export interface Failure { readonly error: unknown; readonly cause?: unknown }'
  ),
  tbPass(
    'control-error-and-cause-class-properties',
    PROBES.logic,
    'class ToastError extends Error { public override readonly cause?: unknown; public readonly error: unknown = null; }'
  ),
  tbPass(
    'control-declare-module-augmentation',
    PROBES.typeOnly,
    'declare module "@mui/material/styles" { interface Palette { tone: { main: string }; tones: string[] } }'
  ),
  tbPass(
    'control-named-derivation-alias',
    PROBES.typeOnly,
    'import type { ToastItem } from "./toast-item";\nexport type ToastDraft = Omit<ToastItem, "id">;'
  ),
  tbPass(
    'control-generic-with-named-argument',
    PROBES.logic,
    'import type { RecoveryOutcome } from "./recovery-outcome";\nclass ToastMapper { public run(): Promise<RecoveryOutcome> { throw new Error(); } }'
  ),
];
FIXTURES.push(...TB_FIXTURES);

/** @param {unknown} entry a resolved rule value @returns {unknown} its severity (index 0 of an array form) */
function severityOf(entry) {
  return Array.isArray(entry) ? entry[0] : entry;
}
/** @param {unknown} entry a resolved `no-restricted-syntax` value @returns {string[]} its selector strings */
function selectorsOf(entry) {
  return Array.isArray(entry)
    ? entry.slice(1).map((e) => (typeof e === 'string' ? e : e.selector))
    : [];
}

/**
 * Resolve the effective `no-restricted-syntax` severity + selectors for a virtual src path.
 * @param {string} file a representative (possibly non-existent) path under a src override scope
 * @returns {Promise<{severity: unknown, selectors: string[]}>}
 */
async function resolveProbe(file) {
  const cfg = await eslint.calculateConfigForFile(file);
  const nrs = cfg.rules?.['no-restricted-syntax'];
  return { severity: severityOf(nrs), selectors: selectorsOf(nrs) };
}

/**
 * Strip type-aware parser settings: calculateConfigForFile returns `parserOptions.project`
 * (type-checked linting), which rejects the virtual fixture paths ("TSConfig does not include
 * this file"). The gates under test are purely syntactic (no-restricted-syntax /
 * no-restricted-imports), so a non-type-aware parse is both sufficient and correct.
 * @param {object} languageOptions resolved languageOptions from calculateConfigForFile
 * @returns {object} the same options with type-aware project settings removed
 */
function sanitizeLanguageOptions(languageOptions) {
  const parserOptions = { ...(languageOptions.parserOptions || {}) };
  delete parserOptions.project;
  delete parserOptions.projectService;
  delete parserOptions.program;
  delete parserOptions.EXPERIMENTAL_useProjectService;
  delete parserOptions.tsconfigRootDir;
  return { ...languageOptions, parserOptions };
}

/**
 * Lint a fixture's code with the RESOLVED languageOptions + rule for its scope.
 * @param {{file: string, code: string, rule: string}} fx a fixture entry
 * @returns {Promise<{ruleId: string|null, message: string, line: number}[]>} the rule's messages
 */
async function runFixture(fx) {
  const cfg = await eslint.calculateConfigForFile(fx.file);
  const linter = new Linter({ configType: 'flat' });
  const messages = linter.verify(
    fx.code,
    [
      {
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: sanitizeLanguageOptions(cfg.languageOptions),
        rules: { [fx.rule]: cfg.rules[fx.rule] },
      },
    ],
    { filename: fx.file }
  );
  return messages.map((m) => ({ ruleId: m.ruleId, message: m.message, line: m.line }));
}

// Resolve all probes concurrently (independent calculateConfigForFile calls).
const probeEntries = await Promise.all(
  Object.entries(PROBES).map(async ([key, file]) => [key, await resolveProbe(file)])
);
const probes = Object.fromEntries(probeEntries);

// Universe: every error-severity `no-restricted-syntax` selector in EVERY src-scoped override
// block, derived from the flat config itself — NOT from the handful of representative probe
// paths. A selector added to a new/unprobed `src/**` scope therefore still enters the universe
// (and the rot-guard demands a fixture for it). A block counts as src-scoped when any of its
// `files` globs targets `src/`; the warn-level base block and the tests-scoped overrides are
// excluded by the severity + scope filters. Config selector strings are identical to those
// `calculateConfigForFile` resolves (ESLint never rewrites them).
const SRC_ERROR_SEVERITIES = new Set(['error', 2]);
/** @param {unknown} files a flat-config block's `files` @returns {boolean} true if any glob targets src/ */
function isSrcScoped(files) {
  return Array.isArray(files) && files.some((f) => typeof f === 'string' && f.startsWith('src/'));
}
/**
 * @param {Array<{files?: unknown, rules?: Record<string, unknown>}>} config the flat config array
 * @returns {string[]} sorted union of error-severity no-restricted-syntax selectors in src scopes
 */
function deriveUniverse(config) {
  const selectors = new Set();
  for (const entry of config) {
    const nrs = entry?.rules?.['no-restricted-syntax'];
    if (!Array.isArray(nrs) || !SRC_ERROR_SEVERITIES.has(nrs[0]) || !isSrcScoped(entry.files)) {
      continue;
    }
    for (const selector of selectorsOf(nrs)) selectors.add(selector);
  }
  return [...selectors].sort();
}
const universe = deriveUniverse(flatConfig);

// Run all fixtures concurrently; each resolves its own config and lints in isolation.
const fixtures = await Promise.all(
  FIXTURES.map(async (fx) => ({
    id: fx.id,
    file: fx.file,
    covers: fx.covers,
    expect: fx.expect,
    rule: fx.rule,
    tag: fx.tag,
    messages: await runFixture(fx),
  }))
);

process.stdout.write(
  JSON.stringify({
    probes,
    universe,
    fixtures,
    typedBoundary: { code: TB_CODE, typeFile: TB_TYPE_FILE, codeProbes: TB_CODE_PROBES },
  })
);
