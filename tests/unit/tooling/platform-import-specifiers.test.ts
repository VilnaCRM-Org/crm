import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');
const SCRIPT = join(root, 'scripts/ci/platform-import-specifiers.mjs');

interface Finding {
  readonly file: string;
  readonly line: number;
  readonly form: string;
  readonly specifier: string;
  readonly rule: string;
  readonly alias: string;
}

interface ValidationRun {
  readonly status: number | null;
  readonly vacuous: boolean;
  readonly findings: Finding[];
  readonly stderr: string;
}

type FixtureTree = Record<string, string>;

const PATHS_FILE = 'tsconfig.paths.json';
const REAL_PATHS = readFileSync(join(root, PATHS_FILE), 'utf8');
const EXPORTS_FILE = 'src/platform/package.json';
const REAL_EXPORTS = readFileSync(join(root, EXPORTS_FILE), 'utf8');
const REAL_ALIASES = Object.keys(
  (JSON.parse(REAL_PATHS) as { compilerOptions: { paths: Record<string, string[]> } })
    .compilerOptions.paths
).filter((alias) => !alias.startsWith('@vilnacrm/platform-module/'));

const tempRoots: string[] = [];

const run = (target: string): ValidationRun => {
  const result = spawnSync('node', [SCRIPT, target], { cwd: root, encoding: 'utf8' });
  const parsed = JSON.parse(result.stdout) as { vacuous: boolean; findings: Finding[] };

  return { status: result.status, stderr: result.stderr, ...parsed };
};

const OUTSIDE_FILE: FixtureTree = { 'src/index.ts': 'export {};\n' };

const runOn = (tree: FixtureTree, defaults: FixtureTree = OUTSIDE_FILE): ValidationRun => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), 'platform-import-specifiers-'));
  tempRoots.push(fixtureRoot);
  Object.entries({
    [PATHS_FILE]: REAL_PATHS,
    [EXPORTS_FILE]: REAL_EXPORTS,
    ...defaults,
    ...tree,
  }).forEach(([file, text]) => {
    mkdirSync(dirname(join(fixtureRoot, file)), { recursive: true });
    writeFileSync(join(fixtureRoot, file), text);
  });

  return run(fixtureRoot);
};

afterAll(() => {
  tempRoots.forEach((path) => rmSync(path, { recursive: true, force: true }));
});

const FORMS: ReadonlyArray<readonly [string, string, string]> = [
  ['import', 'src/platform/probe/value.ts', "import env from '@/config/env';\n"],
  ['import type', 'src/platform/probe/type.ts', "import type Env from '@/config/env';\n"],
  ['export … from', 'src/platform/probe/named.ts', "export { default } from '@/config/env';\n"],
  [
    'export type … from',
    'src/platform/probe/named-type.ts',
    "export type { Env } from '@/config/env';\n",
  ],
  ['export * from', 'src/platform/probe/star.ts', "export * from '@/config/env';\n"],
  ['import()', 'src/platform/probe/dynamic.ts', "export const load = () => import('@/x');\n"],
  ["import('x').T", 'src/platform/probe/type-node.ts', "export type T = import('@/x').T;\n"],
  ['import x = require', 'src/platform/probe/equals.ts', "import x = require('@/x');\n"],
  ['require()', 'src/platform/probe/plain.js', "const x = require('@/x');\n"],
];

describe('PlatformImportSpecifierValidator (issue #419, R-1)', () => {
  it.each(FORMS)('fails the %s form naming the file and the line', (form, file, text) => {
    const result = runOn({ [file]: `\n${text}` });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      {
        file,
        line: 2,
        form,
        specifier: expect.stringMatching(/^@\//),
        rule: 'leaf',
        alias: '@/*',
      },
    ]);
    expect(result.stderr).toContain(`${file}:2: ${form}`);
  });

  it.each([
    [
      'src/platform/probe/computed.ts',
      'export const load = (name: string) => import(name);',
      'import()',
      'import(name)',
    ],
    [
      'src/platform/probe/computed.js',
      'module.exports = (name) => require(`@/${name}`);',
      'require()',
      'require(`@/${name}`)',
    ],
  ])('fails %s, whose import is computed and cannot be resolved', (file, text, form, call) => {
    const result = runOn({ [file]: `${text}\n` });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      { file, line: 1, form, specifier: call, rule: 'computed', alias: 'its target' },
    ]);
    expect(result.stderr).toContain(
      `${file}:1: ${form} '${call}' is computed, so the check cannot resolve its target.`
    );
  });

  it.each([
    ['src/modules/probe/computed.ts', 'import()', 'import(`@/platform/${name}`)'],
    ['.storybook/computed.ts', 'import()', 'import(`@/platform/${name}`)'],
    ['src/modules/probe/computed.js', 'require()', 'require(`@/platform/${name}`)'],
  ])('fails %s, which reaches the platform through a computed import', (file, form, call) => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [file]: `export const load = (name) => ${call};\n`,
    });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      { file, line: 1, form, specifier: call, rule: 'computed', alias: 'its target' },
    ]);
  });

  it('stays silent on a computed import in a test file outside the platform', () => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      'tests/unit/modules/probe.test.ts':
        'export const load = (name: string) => import(`@/platform/${name}`);\n',
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it('covers the nine forms R-1 lists', () => {
    expect(new Set(FORMS.map(([form]) => form)).size).toBe(9);
  });

  it.each([
    ['src/platform/probe/module.mts', "import x from '@/x';\n", 'import'],
    ['src/platform/probe/common.cts', "import x = require('@/x');\n", 'import x = require'],
    [
      'src/platform/probe/view.jsx',
      "import x from '@/x';\nexport const V = () => <i>{x}</i>;\n",
      'import',
    ],
    [
      'src/platform/probe/cast.ts',
      "export const load = <Promise<unknown>>import('@/x');\n",
      'import()',
    ],
  ])('fails %s, parsed as the script kind its extension names', (file, text, form) => {
    expect(runOn({ [file]: text }).findings).toEqual([
      { file, line: 1, form, specifier: '@/x', rule: 'leaf', alias: '@/*' },
    ]);
  });

  it('reads every alias of the real tsconfig.paths.json', () => {
    expect(REAL_ALIASES).toEqual([
      '@/*',
      '@',
      '@auth',
      '@auth/*',
      '@tests/*',
      '@notifications/*',
      '@stories/*',
      '@scripts/*',
    ]);
  });

  it.each([
    ['@/x', '@/*'],
    ['@', '@'],
    ['@auth', '@auth'],
    ['@auth/x', '@auth/*'],
    ['@tests/x', '@tests/*'],
    ['@notifications/x', '@notifications/*'],
    ['@stories/x', '@stories/*'],
    ['@scripts/x', '@scripts/*'],
  ])('fails an import of %s naming the alias %s', (specifier, alias) => {
    const file = 'src/platform/components/probe.ts';
    const result = runOn({ [file]: `\nimport x from '${specifier}';\n` });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      { file, line: 2, form: 'import', specifier, rule: 'leaf', alias },
    ]);
    expect(result.stderr).toContain(`${file}:2: import '${specifier}' leaves the platform`);
    expect(result.stderr).toContain(`through ${alias}.`);
  });

  it('fails a relative import that resolves outside src/', () => {
    const file = 'src/platform/components/error-boundary/probe.stories.tsx';
    const specifier = '../../../../.storybook/story-callbacks';
    const result = runOn({ [file]: `\nimport { noop } from '${specifier}';\n` });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      {
        file,
        line: 2,
        form: 'import',
        specifier,
        rule: 'leaf',
        alias: 'a relative path outside src/',
      },
    ]);
  });

  it('fails an alias a fixture tsconfig.paths.json adds, with no validator edit', () => {
    const paths = JSON.parse(REAL_PATHS) as {
      compilerOptions: { paths: Record<string, string[]> };
    };
    paths.compilerOptions.paths['@new/*'] = ['./src/new/*'];
    const file = 'src/platform/components/probe.ts';
    const result = runOn({
      [PATHS_FILE]: JSON.stringify(paths),
      [file]: "import x from '@new/x';\n",
    });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      { file, line: 1, form: 'import', specifier: '@new/x', rule: 'leaf', alias: '@new/*' },
    ]);
    expect(runOn({ [file]: "import x from '@new/x';\n" }).findings).toEqual([]);
  });

  it('stays silent on an interim edge into src/routes/types and on a platform key', () => {
    const result = runOn({
      'src/platform/components/types/ui-app-shell/index.ts':
        "import type { ShellSlot } from '../../../../routes/types/shell-slot';\n" +
        "export { ApiError } from '@vilnacrm/platform-module/api-errors';\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it.each([
    [
      'src/platform/components/error-boundary/error-fallback.stories.tsx',
      "import { noop } from '@stories/story-callbacks';",
    ],
    [
      'src/platform/features/notification-outlet/components/notification-outlet/' +
        'ui-notification-outlet.stories.tsx',
      "import { withRaisedNotifications } from '@stories/notification-story-decorators';",
    ],
  ])('fails a copy of %s that brings back its .storybook import', (file, oldImport) => {
    const current = readFileSync(join(root, file), 'utf8');
    const result = runOn({ [file]: `${oldImport}\n${current}` });

    expect(current).not.toContain('@stories/');
    expect(result.findings).toEqual([
      expect.objectContaining({ file, line: 1, form: 'import', alias: '@stories/*' }),
    ]);
  });

  it('stays silent on a relative import and on the platform specifier', () => {
    const result = runOn({
      'src/platform/lib/api-errors/conflict-error.ts':
        "import ApiError from './api-error';\nimport type T from '../types/t';\n" +
        "export { ApiError } from '@vilnacrm/platform-module/api-errors';\n" +
        "export const load = () => import('./api-error');\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it('lets code outside src/platform use every other alias', () => {
    const result = runOn({
      'src/platform/lib/api-errors/api-error.ts': 'export default class ApiError {}\n',
      'src/modules/user/index.ts': "import env from '@/config/env';\n",
    });

    expect(result.findings).toEqual([]);
    expect(result.status).toBe(0);
  });

  it.each(FORMS)('fails the %s form reaching the platform from outside', (form, file, text) => {
    const outside = file.replace('src/platform/probe/', 'src/modules/user/probe/');
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [outside]: `\n${text.replace(/'@\/[^']*'/, "'@/platform/errors'")}`,
    });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      {
        file: outside,
        line: 2,
        form,
        specifier: '@/platform/errors',
        rule: 'outside',
        alias: '@/platform/*',
      },
    ]);
    expect(result.stderr).toContain(
      `${outside}:2: ${form} '@/platform/errors' reaches the platform`
    );
  });

  it.each([
    ['src/modules/user/probe.ts', '@/platform', '@/platform'],
    ['src/modules/user/probe.ts', '@/platform/lib/theme', '@/platform/*'],
    ['src/modules/user/probe.ts', '@vilnacrm/platform-module', '@vilnacrm/platform-module'],
    ['src/modules/user/probe.ts', '../../platform/errors', 'a relative path into src/platform/'],
    ['src/routes/probe.ts', '../platform', 'a relative path into src/platform/'],
    ['src/routes/probe.ts', '../platform/x', 'a relative path into src/platform/'],
    ['.storybook/preview.ts', '../src/platform/lib/theme', 'a relative path into src/platform/'],
    ['.storybook/decorators.tsx', '@/platform/lib/theme', '@/platform/*'],
  ])('fails %s importing %s as %s', (file, specifier, alias) => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [file]: `import x from '${specifier}';\n`,
    });

    expect(result.status).toBe(1);
    expect(result.findings).toEqual([
      { file, line: 1, form: 'import', specifier, rule: 'outside', alias },
    ]);
  });

  it('fails a require() of the platform in a .js file outside it', () => {
    const file = 'src/legacy/probe.js';
    const result = runOn({
      'src/platform/config/env/index.ts': 'export {};\n',
      [file]: "const env = require('@/platform/config/env');\n",
    });

    expect(result.findings).toEqual([
      {
        file,
        line: 1,
        form: 'require()',
        specifier: '@/platform/config/env',
        rule: 'outside',
        alias: '@/platform/*',
      },
    ]);
  });

  it.each(FORMS)(
    'fails the %s form naming a platform key that does not exist',
    (form, file, text) => {
      const outside = file.replace('src/platform/probe/', 'src/modules/user/probe/');
      const specifier = '@vilnacrm/platform-module/not-a-key';
      const result = runOn({
        'src/platform/lib/api-errors/index.ts': 'export {};\n',
        [outside]: `\n${text.replace(/'@\/[^']*'/, `'${specifier}'`)}`,
      });

      expect(result.status).toBe(1);
      expect(result.findings).toEqual([
        {
          file: outside,
          line: 2,
          form,
          specifier,
          rule: 'key',
          alias: 'no key of src/platform/package.json',
        },
      ]);
      expect(result.stderr).toContain(`${outside}:2: ${form} '${specifier}' names no key`);
    }
  );

  it.each(['src/modules/user/probe.ts', 'src/platform/components/probe.ts', '.storybook/probe.ts'])(
    'fails a platform specifier in %s that names no exports key',
    (file) => {
      const specifier = '@vilnacrm/platform-module/di/container-provider';
      const result = runOn({
        'src/platform/lib/api-errors/index.ts': 'export {};\n',
        [file]: `import x from '${specifier}';\n`,
      });

      expect(result.status).toBe(1);
      expect(result.findings).toEqual([
        {
          file,
          line: 1,
          form: 'import',
          specifier,
          rule: 'key',
          alias: 'no key of src/platform/package.json',
        },
      ]);
      expect(result.stderr).toContain(`'${specifier}' names no key of src/platform/package.json.`);
    }
  );

  it('matches a one-* exports key by its prefix and suffix (Story 2.22)', () => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      'src/modules/user/probe.ts':
        "import en from '@vilnacrm/platform-module/ui/ui-footer/i18n/en.json';\n" +
        "import uk from '@vilnacrm/platform-module/ui/ui-footer/i18n/uk.json';\n" +
        "import yaml from '@vilnacrm/platform-module/ui/ui-footer/i18n/en.yaml';\n" +
        "import bare from '@vilnacrm/platform-module/ui/ui-footer/i18n/.json';\n",
    });

    expect(result.findings.map(({ line, specifier, rule }) => [line, specifier, rule])).toEqual([
      [3, '@vilnacrm/platform-module/ui/ui-footer/i18n/en.yaml', 'key'],
      [4, '@vilnacrm/platform-module/ui/ui-footer/i18n/.json', 'key'],
    ]);
  });

  it('stays silent on declared platform keys used from outside, .storybook included', () => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      'src/modules/user/probe.ts':
        "import type { RegistrarSource } from '@vilnacrm/platform-module/di/types';\n" +
        "import { ApiError } from '@vilnacrm/platform-module/api-errors';\n",
      '.storybook/probe.ts': "import { ApiError } from '@vilnacrm/platform-module/api-errors';\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it.each([
    ['tests/unit/modules/user/probe.test.ts', '@/platform/lib/theme', '@/platform/*'],
    ['tests/integration/probe.test.tsx', '@/platform', '@/platform'],
    ['tests/utils/probe.ts', '../../src/platform/x', 'a relative path into src/platform/'],
    ['tests/e2e/probe.spec.ts', '@vilnacrm/platform-module', '@vilnacrm/platform-module'],
    ['tests/unit/platformish/probe.test.ts', '@/platform/x', '@/platform/*'],
  ])(
    'fails the test file %s importing %s as %s (#419, R-1 tests rule)',
    (file, specifier, alias) => {
      const result = runOn({
        'src/platform/lib/api-errors/index.ts': 'export {};\n',
        [file]: `import x from '${specifier}';\n`,
      });

      expect(result.status).toBe(1);
      expect(result.findings).toEqual([
        { file, line: 1, form: 'import', specifier, rule: 'outside', alias },
      ]);
    }
  );

  it('fails a test file naming a platform key that does not exist', () => {
    const file = 'tests/unit/probe.test.ts';
    const specifier = '@vilnacrm/platform-module/not-a-key';
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [file]: `import x from '${specifier}';\n`,
    });

    expect(result.findings).toEqual([
      {
        file,
        line: 1,
        form: 'import',
        specifier,
        rule: 'key',
        alias: 'no key of src/platform/package.json',
      },
    ]);
  });

  it.each([
    'mock',
    'doMock',
    'unmock',
    'dontMock',
    'setMock',
    'createMockFromModule',
    'requireActual',
    'requireMock',
  ])('fails a jest.%s of a platform path from a test file', (method) => {
    const file = 'tests/unit/probe.test.ts';
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [file]: `\njest.${method}('@/platform/lib/theme/x');\n`,
    });

    expect(result.findings).toEqual([
      {
        file,
        line: 2,
        form: `jest.${method}()`,
        specifier: '@/platform/lib/theme/x',
        rule: 'outside',
        alias: '@/platform/*',
      },
    ]);
  });

  it('stays silent on a jest call that names no module', () => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      'tests/unit/probe.test.ts':
        "jest.fn('@/platform/x');\njest.mock(name);\nother.mock('@/platform/x');\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it.each([
    'tests/unit/tooling/probe.test.ts',
    'tests/unit/platform/lib/probe.test.ts',
    'tests/integration/platform/probe.test.ts',
    'tests/utils/platform/probe.ts',
  ])('stays silent on a deep platform import from %s', (file) => {
    const result = runOn({
      'src/platform/lib/api-errors/index.ts': 'export {};\n',
      [file]: "import x from '@/platform/lib/theme/x';\njest.mock('@/platform/lib/theme/x');\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it('fails the vacuity guard on a tree with no file under src/platform', () => {
    const result = runOn({ 'src/modules/user/index.ts': 'export {};\n' });

    expect(result.status).toBe(1);
    expect(result.vacuous).toBe(true);
    expect(result.stderr).toContain('pass vacuously');
  });

  it('fails the vacuity guard on a tree with no file outside src/platform', () => {
    const result = runOn({ 'src/platform/lib/api-errors/index.ts': 'export {};\n' }, {});

    expect(result.status).toBe(1);
    expect(result.vacuous).toBe(true);
    expect(result.stderr).toContain('none outside it');
  });

  it('passes the real tree', () => {
    const result = run(root);

    expect(result.vacuous).toBe(false);
    expect(result.findings).toEqual([]);
    expect(result.status).toBe(0);
  });
});
