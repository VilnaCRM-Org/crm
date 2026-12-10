// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import fs from 'fs';
import path from 'path';

import * as ts from 'typescript';

import PlatformBoundPathGuard from '@tests/utils/platform-bound-path-guard';

type AllowedTarget = {
  id: string;
  reason: string;
  path: string | string[];
  specifier: string;
  sample: string;
  sampleSpecifier: string;
};

type ExemptFile = { path: string; reason: string };

type ExemptPattern = { id: string; reason: string; globs: string[]; paths: string[] };

type DiCollaboratorPolicy = {
  ALLOWED_LIBRARIES: string[];
  ALLOWED_TARGETS: AllowedTarget[];
  EXEMPT_PATTERNS: ExemptPattern[];
  EXEMPT_RENDER_PATH_FILES: ExemptFile[];
  LOGIC_SOURCE_GLOBS: string[];
  LOGIC_SOURCE_PATHS: string[];
  ALLOWED_LIBRARY_SPECIFIER: string;
  PROJECT_SPECIFIER: string;
  RESTRICTED_LIBRARY_ADAPTERS: ExemptFile[];
  RUNTIME_IMPORT_SHAPES: string[];
  allowedTargetPaths: () => string[];
  allowedTargetSpecifier: () => string;
  collaboratorSelectors: () => Array<{ selector: string; message: string }>;
  exemptGlobs: () => string[];
  exemptPaths: () => string[];
};

type ForbiddenRule = {
  name: string;
  severity: string;
  from: { path: string | string[]; pathNot?: string[] };
  to: { path: string; pathNot?: string[]; dependencyTypesNot?: string[] };
};

const projectRoot = path.resolve(__dirname, '..', '..', '..');

new PlatformBoundPathGuard(projectRoot).verify('di-collaborator-gate');

type DiCollaboratorPaths = {
  ALLOWED_TARGET_LOCATIONS: Record<string, Omit<AllowedTarget, 'id' | 'reason'>>;
  COMPOSITION_ROOT_FILES: string[];
};

type DiCollaboratorRules = {
  withPaths: (paths: DiCollaboratorPaths) => DiCollaboratorPolicy;
};

const rules = require('../../../config/di-collaborator-policy.js') as DiCollaboratorRules;
const paths = require('../../../config/di-collaborator-paths.js') as DiCollaboratorPaths;
const policy = rules.withPaths(paths);
const depcruise = require('../../../.dependency-cruiser.js') as { forbidden: ForbiddenRule[] };

const rule = depcruise.forbidden.find(
  (candidate) => candidate.name === 'injectable-classes-no-value-imports'
) as ForbiddenRule;

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

const exists = (relativePath: string): boolean =>
  fs.existsSync(path.join(projectRoot, relativePath));

const matchesAny = (patterns: string[], value: string): boolean =>
  patterns.some((pattern) => new RegExp(pattern).test(value));

const walk = (relativeDir: string): string[] => {
  const absolute = path.join(projectRoot, relativeDir);
  if (!fs.existsSync(absolute)) return [];
  return fs.readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
    const child = `${relativeDir}/${entry.name}`;
    return entry.isDirectory() ? walk(child) : [child];
  });
};

const ERRORS_BARREL = '@vilnacrm/platform-module/api-errors';

const barrelLaundering = (file: string, source: string): string[] =>
  ts
    .createSourceFile(file, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS)
    .statements.filter(ts.isImportDeclaration)
    .filter(
      (statement) =>
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.moduleSpecifier.text === ERRORS_BARREL &&
        !statement.importClause?.isTypeOnly
    )
    .flatMap((statement) => {
      const bindings = statement.importClause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) {
        return [`${file}: * as ${bindings.name.text}`];
      }
      return (bindings?.elements ?? [])
        .filter((element) => !element.isTypeOnly)
        .filter((element) => (element.propertyName ?? element.name).text === 'ErrorParser')
        .map(() => `${file}: ErrorParser`);
    });

const inScope = (file: string): boolean =>
  matchesAny(policy.LOGIC_SOURCE_PATHS, file) && !matchesAny(policy.exemptPaths(), file);

const sourceFiles = walk('src').filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'));

const withoutComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

const INJECTABLE_DECORATOR = /(^|[^\w$.])@injectable\s*\(/;

const injectableFiles = sourceFiles.filter((file) =>
  INJECTABLE_DECORATOR.test(withoutComments(readFile(file)))
);

const allowedTargetSpecifier = new RegExp(policy.allowedTargetSpecifier());
const projectSpecifier = new RegExp(policy.PROJECT_SPECIFIER);
const allowedLibrary = new RegExp(policy.ALLOWED_LIBRARY_SPECIFIER);

const isForbiddenSpecifier = (specifier: string): boolean =>
  projectSpecifier.test(specifier)
    ? !allowedTargetSpecifier.test(specifier)
    : !allowedLibrary.test(specifier);

describe('DI collaborator gate — one policy, two layers (issue #130)', () => {
  it('wires the dependency-cruiser rule straight from the shared policy', () => {
    expect(rule).toBeDefined();
    expect(rule.severity).toBe('error');
    expect(rule.from.path).toEqual(policy.LOGIC_SOURCE_PATHS);
    expect(rule.from.pathNot).toEqual(policy.exemptPaths());
    expect(rule.to.pathNot).toEqual(policy.allowedTargetPaths());
    expect(rule.to.dependencyTypesNot).toContain('type-only');
  });

  it.each(['data-providers', 'transformers'])(
    'gates the feature %s folder on both layers',
    (folder) => {
      const file = `src/modules/user/features/auth/${folder}/hypothetical-thing.ts`;

      expect(policy.LOGIC_SOURCE_GLOBS).toContain(`src/modules/*/features/*/${folder}/**/*.ts`);
      expect(inScope(file)).toBe(true);
    }
  );

  it('gates the module-shared transformers folder on both layers', () => {
    const file = 'src/modules/user/transformers/hypothetical-thing.ts';

    expect(policy.LOGIC_SOURCE_GLOBS).toContain('src/modules/*/transformers/**/*.ts');
    expect(inScope(file)).toBe(true);
  });

  it('gates the platform api-errors folder on both layers', () => {
    const file = 'src/platform/lib/api-errors/hypothetical-thing.ts';

    expect(policy.LOGIC_SOURCE_GLOBS).toContain('src/platform/lib/api-errors/**/*.ts');
    expect(inScope(file)).toBe(true);
  });

  it('admits the platform error classes, their code map and the barrel, not the parser', () => {
    const targets = policy.allowedTargetPaths();
    const admitted = (file: string): boolean => matchesAny(targets, file);

    expect(admitted('src/platform/lib/api-errors/index.ts')).toBe(true);
    expect(admitted('src/platform/lib/api-errors/authentication-error.ts')).toBe(true);
    expect(admitted('src/platform/lib/api-errors/api-error-codes.ts')).toBe(true);
    expect(admitted('src/platform/utils/error-parsing/error-parser.ts')).toBe(false);
    expect(admitted('src/platform/utils/error-parsing/abort-error-detector.ts')).toBe(false);
  });

  it('lets no logic file value-import ErrorParser through the platform api-errors barrel', () => {
    const files = walk('src').filter(inScope);

    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((file) => barrelLaundering(file, readFile(file)))).toEqual([]);
  });

  it.each([
    [
      'a named ErrorParser binding',
      "import { ApiError, ErrorParser } from '@vilnacrm/platform-module/api-errors';\n",
      ['probe.ts: ErrorParser'],
    ],
    [
      'an aliased ErrorParser binding',
      "import { ErrorParser as Parser } from '@vilnacrm/platform-module/api-errors';\n",
      ['probe.ts: ErrorParser'],
    ],
    [
      'a namespace import of the barrel',
      "import * as Errors from '@vilnacrm/platform-module/api-errors';\n",
      ['probe.ts: * as Errors'],
    ],
  ])('flags %s', (_name, source, expected) => {
    expect(barrelLaundering('probe.ts', source)).toEqual(expected);
  });

  it.each([
    [
      'a plain error-class import',
      "import { ApiError } from '@vilnacrm/platform-module/api-errors';\n",
    ],
    [
      'a type-only ErrorParser import',
      "import type { ErrorParser } from '@vilnacrm/platform-module/api-errors';\n",
    ],
    [
      'an inline type ErrorParser specifier',
      "import { type ErrorParser, ApiError } from '@vilnacrm/platform-module/api-errors';\n",
    ],
    [
      'a type-only namespace import',
      "import type * as Errors from '@vilnacrm/platform-module/api-errors';\n",
    ],
    ['ErrorParser from its own file', "import ErrorParser from './error-parser';\n"],
  ])('leaves %s alone', (_name, source) => {
    expect(barrelLaundering('probe.ts', source)).toEqual([]);
  });

  it('wires the ESLint gate straight from the same shared policy', () => {
    const config = readFile('eslint.config.mjs');

    expect(config).toContain("import diCollaboratorPaths from './config/di-collaborator-paths.js'");
    expect(config).toContain(
      "import diCollaboratorRules from './config/di-collaborator-policy.js'"
    );
    expect(config).toContain('diCollaboratorRules.withPaths(diCollaboratorPaths)');
    expect(config).toContain('diCollaboratorPolicy.LOGIC_SOURCE_GLOBS');
    expect(config).toContain('diCollaboratorPolicy.exemptGlobs()');
    expect(config).toContain('diCollaboratorPolicy.collaboratorSelectors()');
    expect(config).toContain('noUninjectedCollaboratorSelectors');
  });

  it('runs both layers under `make lint`', () => {
    const lintTarget = readFile('Makefile')
      .split('\n')
      .find((line) => line.startsWith('lint:'));

    expect(lintTarget).toContain('lint-eslint');
    expect(lintTarget).toContain('lint-deps');
  });
});

describe('DI collaborator gate — scope covers every injectable class (issue #130)', () => {
  it('finds injectable classes to gate', () => {
    expect(injectableFiles.length).toBeGreaterThan(0);
  });

  it('leaves no `@injectable()` class outside the enforced scope', () => {
    expect(injectableFiles.filter((file) => !inScope(file))).toEqual([]);
  });

  it('never lets a carve-out hide an `@injectable()` class', () => {
    const hidden = policy.EXEMPT_RENDER_PATH_FILES.filter((file) =>
      readFile(file.path).includes('@injectable()')
    );

    expect(hidden).toEqual([]);
  });

  it('keeps the scope disjoint from the component-side rule (#128) — no .tsx is gated', () => {
    const components = walk('src').filter((file) => file.endsWith('.tsx'));

    expect(components.length).toBeGreaterThan(0);
    expect(components.filter(inScope)).toEqual([]);
  });

  // ESLint only ever sees `.ts` (its `files` globs say so), so dependency-cruiser needs an
  // explicit `.tsx` exclusion or a component placed in a gated directory would be flagged by
  // BOTH this rule and the #128 component rule — the double-flag the policy promises not to do.
  it('excludes .tsx on the dependency-cruiser layer too, not just by convention', () => {
    const hypothetical = 'src/platform/lib/observability/hypothetical-widget.tsx';

    expect(matchesAny(policy.LOGIC_SOURCE_PATHS, hypothetical)).toBe(true);
    expect(inScope(hypothetical)).toBe(false);
    expect(policy.LOGIC_SOURCE_GLOBS.every((glob) => glob.endsWith('.ts'))).toBe(true);
  });

  it('gates the directories hooks live in, so the react-hooks carve-out is load-bearing', () => {
    const hookPatterns = policy.EXEMPT_PATTERNS.filter((pattern) => pattern.id === 'react-hooks');
    const carveOutPaths = hookPatterns.flatMap((pattern) => pattern.paths);
    const carveOutGlobs = hookPatterns.flatMap((pattern) => pattern.globs);
    const gatedHooks = sourceFiles.filter(
      (file) => /\/use-[a-z0-9-]+\.ts$/.test(file) && matchesAny(policy.LOGIC_SOURCE_PATHS, file)
    );

    expect(hookPatterns).toHaveLength(1);
    expect(carveOutGlobs).toEqual(['**/use-*.ts']);
    expect(gatedHooks).toContain('src/modules/user/features/auth/stores/use-auth-state.ts');
    expect(gatedHooks.filter((file) => !matchesAny(carveOutPaths, file))).toEqual([]);
    expect(gatedHooks.filter(inScope)).toEqual([]);
  });
});

describe('DI collaborator gate — the policy lists stay honest (issue #130)', () => {
  it.each(policy.EXEMPT_RENDER_PATH_FILES.map((file) => [file.path, file.reason]))(
    'render-path carve-out %s still exists and states a reason',
    (relativePath, reason) => {
      expect(exists(relativePath)).toBe(true);
      expect(reason.length).toBeGreaterThan(10);
    }
  );

  it.each(policy.RESTRICTED_LIBRARY_ADAPTERS.map((adapter) => [adapter.path]))(
    'restricted-library adapter %s still exists',
    (relativePath) => {
      expect(exists(relativePath)).toBe(true);
    }
  );

  it.each(policy.ALLOWED_TARGETS.map((target) => target.id))(
    'allowlist entry %s still matches a real file on both layers',
    (id) => {
      const entry = policy.ALLOWED_TARGETS.find((target) => target.id === id) as AllowedTarget;
      const paths = Array.isArray(entry.path) ? entry.path : [entry.path];

      expect(exists(entry.sample)).toBe(true);
      expect(matchesAny(paths, entry.sample)).toBe(true);
      expect(matchesAny([entry.specifier], entry.sampleSpecifier)).toBe(true);
      expect(entry.reason.length).toBeGreaterThan(10);
    }
  );

  it('keeps every structural carve-out expressed on both layers', () => {
    policy.EXEMPT_PATTERNS.forEach((pattern) => {
      expect(pattern.globs.length).toBeGreaterThan(0);
      expect(pattern.paths.length).toBeGreaterThan(0);
    });
  });
});

describe('DI collaborator gate — the ESLint specifier policy behaves (issue #130)', () => {
  // Real collaborators the gate must reject, plus near-miss names that a loose allowlist
  // regex would wrongly let through (`base-api-client-impl`, `tokens-registry`,
  // `evil-mutation`, `error-codes` outside its home). An allowlist entry that starts
  // matching one of these is a hole, not a convenience.
  const forbidden = [
    './api-status-error-factory',
    '../repositories/login-api',
    '@vilnacrm/platform-module/https-client/http-error-guard',
    '@/services/observability/observability-core',
    '@vilnacrm/platform-module/observability',
    '@vilnacrm/platform-module/observability/pii-scrubber',
    '@auth/utils/auth-request-errors',
    '@auth/stores/use-auth-store',
    '@auth/repositories',
    '@auth/stores',
    '@vilnacrm/platform-module/error-handling',
    '@/modules/user/store/login-response-mapper',
    './tokens-registry',
    '@/services/foo/tokens-thing',
    './base',
    './base-repository',
    '../base-api-client-impl',
    '@/utils/base-api',
    './mutation',
    './create-user-mutation-runner',
    '@/services/evil-mutation',
    '@/services/evil-query',
    '@auth/utils/sneaky-mutation',
    '@auth/utils/sneaky-query',
    '@/services/evil/http-error',
    '@/services/https-client/response-messages-builder',
    '@/utils/error-codes',
    '@auth/stores/response-schemas',
    '@vilnacrm/platform-module/api-errors-extra',
    '@vilnacrm/platform-module/api-errors/error-parser',
    '@vilnacrm/platform-module/api-errors/abort-error-detector',
    '@vilnacrm/platform-module/api-errors/../../services/error',
    './error-parser',
    './api-error-guard',
    '@vilnacrm/platform-module/env/../../services/observability/observability-core',
    '@vilnacrm/platform-module/env/env-schema',
    '@auth/types/../repositories/registration-api',
    '@/config/api-config',
    '@/config/api-config-builder',
    '@/config/environment',
    '@/routes/route-paths-extra',
    'zod',
    'zod/v4',
    '@apollo/client',
    '@apollo/client/link/context',
    '@sentry/react',
    '@sentry/browser',
    'web-vitals',
    'web-vitals/attribution',
    // UI libraries have no business inside a logic class — they belong to the `.tsx`
    // components and hooks that this scope deliberately excludes.
    'react',
    '@mui/material',
  ];

  const allowed = [
    '@vilnacrm/platform-module/env',
    '@vilnacrm/platform-module/env/raw-env',
    '@/routes/route-paths',
    '@/modules/user/config/tokens',
    './tokens',
    '@vilnacrm/platform-module/https-client',
    '@vilnacrm/platform-module/api-errors',
    '@vilnacrm/platform-module/error-parsing/tokens',
    './api-error',
    './api-error-codes',
    '../api-errors/authentication-error',
    './http-error',
    '@vilnacrm/platform-module/https-client/http-error',
    './response-messages',
    './error-codes',
    '@auth/utils/response-schemas',
    './create-user-mutation',
    './current-user-query',
    '@/modules/user/features/settings/repositories/update-user-mutation',
    '@/modules/user/features/settings/repositories/current-user-query',
    './base-api',
    '@/modules/user',
    '@/modules/user/features/auth',
    '@auth',
    '@/services/types/observability/observability',
    '@vilnacrm/platform-module/observability/types',
    '@vilnacrm/platform-module/observability/tokens',
    'tsyringe',
    'reflect-metadata',
    'uuid',
  ];

  it.each(forbidden)('rejects the value import %s', (specifier) => {
    expect(isForbiddenSpecifier(specifier)).toBe(true);
  });

  it.each(allowed)('accepts the value import %s', (specifier) => {
    expect(isForbiddenSpecifier(specifier)).toBe(false);
  });

  it('accepts every declared library and nothing else', () => {
    policy.ALLOWED_LIBRARIES.forEach((library) => {
      expect(isForbiddenSpecifier(library)).toBe(false);
      expect(isForbiddenSpecifier(`${library}/sub/path`)).toBe(false);
    });

    // The third-party half is an allowlist, not a denylist: an unnamed package is rejected by
    // default, so a future behavioral dependency cannot slip in without a policy edit.
    expect(isForbiddenSpecifier('dayjs')).toBe(true);
    expect(isForbiddenSpecifier('lodash')).toBe(true);
    expect(isForbiddenSpecifier('tsyringe-extra')).toBe(true);
  });
});

describe('DI collaborator gate — allowlisted barrels expose data only (issue #130)', () => {
  // The gate lets a logic class value-import a module/feature barrel because issue #107 makes the
  // barrel the only legal way across the boundary. That is only safe while the barrel's VALUE
  // surface stays data — a barrel that re-exported an injectable implementation would launder it
  // past the gate. This pins the invariant the honest-limitation section relies on.
  const barrelPaths = [
    'src/modules/user/features/auth/index.ts',
    'src/platform/lib/api-errors/index.ts',
  ];
  const typesOnlyBarrelPaths = [
    'src/modules/user/index.ts',
    'src/modules/notifications/index.ts',
    'src/modules/notifications/features/notifications/index.ts',
  ];

  // Collapse the barrel to one statement per line first: a multi-line
  // `export {\n  A,\n} from './x'` would otherwise be invisible to a line-oriented scan and
  // silently pass the purity assertion.
  const valueReExports = (barrel: string): string[] =>
    readFile(barrel)
      .replace(/\s+/g, ' ')
      .split(';')
      .map((statement) => statement.trim())
      .filter(
        (statement) => statement.startsWith('export ') && !statement.startsWith('export type ')
      )
      .map((statement) => /from ['"]([^'"]+)['"]/.exec(statement)?.[1] ?? '')
      .filter(Boolean);

  const parser = require('@typescript-eslint/parser') as {
    parse: (
      code: string,
      options: object
    ) => { body: ReadonlyArray<{ type: string; exportKind?: string }> };
  };

  const valueExports = (code: string): string[] =>
    parser
      .parse(code, { sourceType: 'module' })
      .body.filter(({ type, exportKind }) => type.startsWith('Export') && exportKind !== 'type')
      .map(({ type }) => type);

  it.each(barrelPaths)('%s re-exports values only from allowlisted contract modules', (barrel) => {
    const sources = valueReExports(barrel);

    expect(sources.length).toBeGreaterThan(0);
    sources.forEach((source) => {
      expect(allowedTargetSpecifier.test(source)).toBe(true);
    });
  });

  it.each(typesOnlyBarrelPaths)('%s re-exports no value at all', (barrel) => {
    expect(readFile(barrel).trim().length).toBeGreaterThan(0);
    expect(valueExports(readFile(barrel))).toEqual([]);
  });

  it.each([
    ['a local value', 'export const collaborator = {};'],
    ['a local class', 'export class Collaborator {}'],
    ['a default value', 'export default {};'],
    ['a named value re-export', "export { collaborator } from './collaborator';"],
    ['a value star re-export', "export * from './collaborator';"],
    ['a value without a semicolon', 'export const collaborator = {}'],
  ])('finds %s in a barrel', (_name, code) => {
    expect(valueExports(code)).toHaveLength(1);
  });

  it.each([
    ['a type alias', 'export type Draft = string;'],
    ['an interface', 'export interface Draft {}'],
    ['a type re-export', "export type { Draft } from './draft';"],
    ['a type star re-export', "export type * from './draft';"],
  ])('leaves %s in a barrel alone', (_name, code) => {
    expect(valueExports(code)).toEqual([]);
  });

  it('covers every barrel the allowlist opens up', () => {
    const allowlisted = walk('src').filter(
      (file) =>
        /^src\/modules\/[^/]+\/index\.ts$/.test(file) ||
        /^src\/modules\/[^/]+\/features\/[^/]+\/index\.ts$/.test(file) ||
        file === 'src/platform/lib/api-errors/index.ts'
    );

    expect(allowlisted.sort()).toEqual([...barrelPaths, ...typesOnlyBarrelPaths].sort());
  });
});

describe('DI collaborator gate — platform entries a logic class may import (#419)', () => {
  const PLATFORM_KEY = '@vilnacrm/platform-module/';
  const INJECTABLE_ENTRIES = [
    'error-handling',
    'error-parsing/abort-error-detector',
    'https-client/deadline-fetch-adapter',
    'https-client/http-error-guard',
    'observability/unseen-failure-reporter',
    'resilience',
  ];
  const entries = Object.entries(
    (JSON.parse(readFile('src/platform/package.json')) as { exports: Record<string, string> })
      .exports
  )
    .filter(([, target]) => /\.tsx?$/.test(target))
    .map(([key, target]) => ({ key: key.slice(2), file: `src/platform/${target.slice(2)}` }));

  const resolveRelative = (from: string, specifier: string): string | null =>
    ['.ts', '.tsx', '/index.ts', '/index.tsx']
      .map((extension) => path.posix.join(path.posix.dirname(from), specifier) + extension)
      .find((candidate) => exists(candidate)) ?? null;

  const valueSources = (file: string): string[] =>
    [...readFile(file).matchAll(/export\s+(?!type\b)[^;]*?from\s+'(\.[^']+)'/g)]
      .map(([, specifier]) => resolveRelative(file, specifier ?? ''))
      .filter((source): source is string => source !== null);

  const exposesInjectable = (file: string): boolean =>
    [file, ...valueSources(file)].some((source) => readFile(source).includes('@injectable()'));

  it('admits no platform entry that declares or re-exports an `@injectable()` class', () => {
    const admitted = entries.filter(({ key }) => allowedTargetSpecifier.test(PLATFORM_KEY + key));

    expect(admitted.length).toBeGreaterThan(0);
    expect(admitted.filter(({ file }) => exposesInjectable(file))).toEqual([]);
  });

  it('names every platform entry that exposes an `@injectable()` class', () => {
    expect(
      entries
        .filter(({ file }) => exposesInjectable(file))
        .map(({ key }) => key)
        .sort()
    ).toEqual(INJECTABLE_ENTRIES);
  });
});

describe('DI collaborator gate — the real ESLint selectors compile and match (#130)', () => {
  // The assertions above validate policy DATA. They would still pass if a selector string were
  // syntactically invalid or silently stopped matching, because they re-derive the semantics in
  // plain `RegExp` instead of running esquery. This block feeds the EXACT selector strings
  // `eslint.config.mjs` installs through a real `Linter`, so a selector regression fails here
  // rather than only surfacing when `make lint-eslint` runs in CI.
  const { Linter } = require('eslint') as typeof import('eslint');
  const tsParser = require('@typescript-eslint/parser') as unknown;

  const selectors = policy.collaboratorSelectors();

  const lint = (code: string): number[] => {
    const messages = new Linter({ configType: 'flat' }).verify(code, {
      languageOptions: {
        parser: tsParser as never,
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      rules: { 'no-restricted-syntax': ['error', ...selectors] },
    });

    return messages.map((message) => message.line);
  };

  it('installs both selectors', () => {
    expect(selectors).toHaveLength(2);
    selectors.forEach((entry) => {
      expect(entry.selector).toContain('ImportDeclaration');
      expect(entry.message).toContain('issue #130');
    });
  });

  it('encodes every slash so the esquery attribute regex cannot terminate early', () => {
    selectors.forEach((entry) => {
      const attributeRegexes = entry.selector.match(/\[source\.value=\/(.*?)\/\]/g) ?? [];

      expect(attributeRegexes.length).toBeGreaterThan(0);
      attributeRegexes.forEach((attribute) => {
        expect(attribute.slice('[source.value=/'.length, -'/]'.length)).not.toContain('/');
      });
    });
  });

  it('parses and runs against real source without throwing', () => {
    expect(() => lint("import { injectable } from 'tsyringe';\n")).not.toThrow();
  });

  it('rejects a value import of the platform HTTPS client inside a logic class', () => {
    expect(lint("import FetchHttpsClient from '../https-client/fetch-https-client';\n")).toEqual([
      1,
    ]);
    expect(
      lint(
        'import FetchHttpsClient from ' +
          "'@vilnacrm/platform-module/https-client/fetch-https-client';\n"
      )
    ).toEqual([1]);
  });

  it('rejects a value import of a project collaborator', () => {
    expect(
      lint(
        "import HttpErrorGuard from '@vilnacrm/platform-module/https-client/http-error-guard';\n"
      )
    ).toEqual([1]);
    expect(lint("import Sibling from './api-status-error-factory';\n")).toEqual([1]);
  });

  it('accepts the contract and data modules on the allowlist', () => {
    const allowlisted = [
      "import HTTP_TOKENS from './tokens';",
      "import BaseAPI from './base-api';",
      "import CREATE_USER from './create-user-mutation';",
      "import { RegistrationResponseSchema } from '@auth/utils/response-schemas';",
      "import { ApiError, ApiErrorCodes } from '@vilnacrm/platform-module/api-errors';",
      "import { HttpError } from '@vilnacrm/platform-module/https-client/http-error';",
      "import Contract from '@/services/types/observability/observability';",
    ].join('\n');

    expect(lint(`${allowlisted}\n`)).toEqual([]);
  });

  it('rejects an allowlisted prefix that traverses back out of its directory', () => {
    const traversals = [
      "import M from '@vilnacrm/platform-module/api-errors/../../store/response-mapper';",
      'import C from ' +
        "'@vilnacrm/platform-module/env/../../services/observability/observability-core';",
      "import R from '@auth/types/../repositories/registration-api';",
    ];

    traversals.forEach((traversal) => {
      expect(lint(`${traversal}\n`)).toEqual([1]);
    });
  });

  it('accepts type-only imports in both spellings, and rejects a mixed one', () => {
    expect(
      lint("import type Guard from '@vilnacrm/platform-module/https-client/http-error-guard';\n")
    ).toEqual([]);
    // Inline-type specifiers are erased by the compiler, so they are not collaborator edges —
    // rejecting them would put this layer at odds with dependency-cruiser's `type-only` class.
    expect(
      lint("import { type UiError } from '@vilnacrm/platform-module/error-handling';\n")
    ).toEqual([]);
    expect(
      lint(
        "import { type UiError, ErrorHandler } from '@vilnacrm/platform-module/error-handling';\n"
      )
    ).toEqual([1]);
  });

  it('rejects a value import of a library outside the allowlist, and side-effect imports', () => {
    expect(lint("import dayjs from 'dayjs';\n")).toEqual([1]);
    expect(lint("import * as lodash from 'lodash';\n")).toEqual([1]);
    expect(lint("import { z } from 'zod';\n")).toEqual([1]);
    expect(lint("import '@/services/observability/observability-core';\n")).toEqual([1]);
  });

  it('accepts the DI mechanism and pure leaf utilities', () => {
    expect(lint("import { inject, injectable } from 'tsyringe';\n")).toEqual([]);
    expect(lint("import 'reflect-metadata';\n")).toEqual([]);
    expect(lint("import { v4 as uuidv4 } from 'uuid';\n")).toEqual([]);
    expect(lint("import type { ZodType } from 'zod';\n")).toEqual([]);
  });
});

const RULES_HALF = 'config/di-collaborator-policy.js';
const STRING_LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
const REPOSITORY_LITERAL = /(?:^|[^\w.-])src\/|@\/|@auth(?![\w-])/;

const COMMENT = /^[ \t]*\/\*\*[\s\S]*?\*\/|^[ \t]*\/\/.*$/gm;

const repositoryLiterals = (text: string): string[] =>
  (text.replace(COMMENT, '').match(STRING_LITERAL) ?? []).filter((literal) =>
    REPOSITORY_LITERAL.test(literal)
  );

describe('the DI collaborator policy split into rules and paths (#419, Story 2.24)', () => {
  it('keeps every repository path and alias out of the rules half', () => {
    expect(repositoryLiterals(readFile(RULES_HALF))).toEqual([]);
  });

  it.each([
    ["  globs: ['src/services/**'],\n"],
    ["const REPOSITORIES = '^@auth/repositories/';\n"],
    ["const ALIAS = '^@/modules/[^/]+/';\n"],
    ['const PATH = `^src/platform/lib/`;\n'],
  ])('fails a rules half that holds %s (must-fail)', (line) => {
    expect(repositoryLiterals(`${readFile(RULES_HALF)}${line}`)).toHaveLength(1);
  });

  it('keeps the paths half the one owner of the repository paths and aliases', () => {
    expect(repositoryLiterals(readFile('config/di-collaborator-paths.js')).length).toBeGreaterThan(
      50
    );
  });

  it('adds the repository composition roots to the file-kind composition-root carve-out', () => {
    const roots = policy.EXEMPT_PATTERNS.find((pattern) => pattern.id === 'composition-roots');

    expect(roots?.globs).toEqual(['**/di.ts', 'src/config/dependency-injection-config.ts']);
    expect(roots?.paths).toEqual(['/di[.]ts$', '^src/config/dependency-injection-config\\.ts$']);
  });

  it('fails a paths half that locates an unknown target kind', () => {
    const location = { path: 'x', specifier: 'x', sample: 'x', sampleSpecifier: 'x' };
    const locations = { ...paths.ALLOWED_TARGET_LOCATIONS, 'no-such-kind': location };

    expect(() => rules.withPaths({ ...paths, ALLOWED_TARGET_LOCATIONS: locations })).toThrow(
      'di-collaborator-paths locates unknown target kinds: no-such-kind'
    );
  });

  it('fails a paths half that leaves a target kind without files', () => {
    const { 'di-tokens': _dropped, ...locations } = paths.ALLOWED_TARGET_LOCATIONS;

    expect(() => rules.withPaths({ ...paths, ALLOWED_TARGET_LOCATIONS: locations })).toThrow(
      'di-collaborator-paths locates no files for the target kind di-tokens'
    );
  });
});
