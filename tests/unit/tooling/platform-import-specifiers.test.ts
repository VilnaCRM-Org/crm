import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');
const SCRIPT = join(root, 'scripts/ci/platform-import-specifiers.mjs');

interface Finding {
  readonly file: string;
  readonly line: number;
  readonly form: string;
  readonly specifier: string;
}

interface ValidationRun {
  readonly status: number | null;
  readonly vacuous: boolean;
  readonly findings: Finding[];
  readonly stderr: string;
}

type FixtureTree = Record<string, string>;

const tempRoots: string[] = [];

const run = (target: string): ValidationRun => {
  const result = spawnSync('node', [SCRIPT, target], { cwd: root, encoding: 'utf8' });
  const parsed = JSON.parse(result.stdout) as { vacuous: boolean; findings: Finding[] };

  return { status: result.status, stderr: result.stderr, ...parsed };
};

const runOn = (tree: FixtureTree): ValidationRun => {
  const fixtureRoot = mkdtempSync(join(tmpdir(), 'platform-import-specifiers-'));
  tempRoots.push(fixtureRoot);
  Object.entries(tree).forEach(([file, text]) => {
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
      { file, line: 2, form, specifier: expect.stringMatching(/^@\//) },
    ]);
    expect(result.stderr).toContain(`${file}:2: ${form}`);
  });

  it('covers the nine forms R-1 lists', () => {
    expect(new Set(FORMS.map(([form]) => form)).size).toBe(9);
  });

  it('stays silent on a relative import and on the platform specifier', () => {
    const result = runOn({
      'src/platform/errors/conflict-error.ts':
        "import ApiError from './api-error';\nimport type T from '../types/t';\n" +
        "export { ApiError } from '@vilnacrm/crm-platform/errors';\n" +
        "export const load = () => import('./api-error');\n",
    });

    expect(result).toEqual({ status: 0, stderr: '', vacuous: false, findings: [] });
  });

  it('ignores files outside src/platform', () => {
    const result = runOn({
      'src/platform/errors/api-error.ts': 'export default class ApiError {}\n',
      'src/modules/user/index.ts': "import env from '@/config/env';\n",
    });

    expect(result.findings).toEqual([]);
    expect(result.status).toBe(0);
  });

  it('fails the vacuity guard on a tree with no file under src/platform', () => {
    const result = runOn({ 'src/modules/user/index.ts': 'export {};\n' });

    expect(result.status).toBe(1);
    expect(result.vacuous).toBe(true);
    expect(result.stderr).toContain('pass vacuously');
  });

  it('passes the real tree', () => {
    const result = run(root);

    expect(result.vacuous).toBe(false);
    expect(result.findings).toEqual([]);
    expect(result.status).toBe(0);
  });
});
