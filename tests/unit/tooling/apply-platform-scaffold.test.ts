// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

type FixtureTree = Record<string, string>;

const SCRIPT = resolve(__dirname, '..', '..', '..', 'scripts/ci/apply-platform-scaffold.ts');
const MANIFESTS = ['src/platform/package.json', 'tsconfig.paths.json', 'src/platform/README.md'];
const temporary: string[] = [];

afterAll(() => temporary.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const BASE: FixtureTree = {
  'src/platform/package.json': json({ exports: { '.': './index.ts' } }),
  'tsconfig.paths.json': json({ compilerOptions: { paths: {} } }),
  'src/platform/README.md': '# Platform\n',
};

const AREA: FixtureTree = {
  'src/platform/lib/flags/index.ts': 'export default 1;\n',
  'src/platform/types/flags/index.ts': 'export type Flags = number;\n',
};

const fixture = (tree: FixtureTree): string => {
  const root = mkdtempSync(join(tmpdir(), 'apply-platform-scaffold-'));
  temporary.push(root);
  Object.entries({ ...BASE, ...tree }).forEach(([file, text]) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  });
  return root;
};

const manifests = (root: string): string[] =>
  MANIFESTS.map((file) => readFileSync(join(root, file), 'utf8'));

const apply = (root: string, args: string[]): { status: number | null; stderr: string } => {
  const run = spawnSync('bun', [SCRIPT, ...args], { cwd: root, encoding: 'utf8' });
  return { status: run.status, stderr: run.stderr };
};

describe('apply-platform-scaffold (#419)', () => {
  it('writes the keys of a generated area into the exports map, the paths and the README', () => {
    const root = fixture(AREA);

    expect(apply(root, ['area', 'flags', 'lib', 'no'])).toEqual({ status: 0, stderr: '' });
    const [exports, tsconfig, readme] = manifests(root);
    expect(JSON.parse(String(exports)).exports).toEqual({
      '.': './index.ts',
      './flags': './lib/flags/index.ts',
      './flags/types': './types/flags/index.ts',
    });
    expect(JSON.parse(String(tsconfig)).compilerOptions.paths).toEqual({
      '@vilnacrm/platform-module/flags': ['./src/platform/lib/flags/index.ts'],
      '@vilnacrm/platform-module/flags/types': ['./src/platform/types/flags/index.ts'],
    });
    expect(readme).toContain('### `lib/flags/`');
    expect(readme).toContain('| `./flags` | `index.ts` |');
  });

  it.each([
    ['a name that is not kebab-case', ['area', 'Flags', 'lib', 'no'], 'lowercase kebab-case'],
    ['a feature name that is not kebab-case', ['feature', 'my_feature'], 'lowercase kebab-case'],
    ['a layer the generator does not offer', ['area', 'flags', 'bogus', 'no'], '"bogus"'],
    ['a di answer other than yes or no', ['area', 'flags', 'lib', 'Yes'], '"Yes"'],
  ])('refuses %s and leaves every manifest untouched', (_label, args, reason) => {
    const root = fixture(AREA);
    const before = manifests(root);

    const run = apply(root, args);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(reason);
    expect(manifests(root)).toEqual(before);
  });

  it('refuses a key the exports map already publishes instead of repointing it', () => {
    const root = fixture({
      ...AREA,
      'src/platform/package.json': json({ exports: { './flags': './lib/old/index.ts' } }),
    });
    const before = manifests(root);

    const run = apply(root, ['area', 'flags', 'lib', 'no']);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(
      'Refusing to generate: these platform keys already exist: ./flags'
    );
    expect(manifests(root)).toEqual(before);
  });

  it('refuses a second run instead of adding the README key rows twice', () => {
    const root = fixture(AREA);
    expect(apply(root, ['area', 'flags', 'lib', 'no']).status).toBe(0);
    const before = manifests(root);

    const run = apply(root, ['area', 'flags', 'lib', 'no']);

    expect(run.status).toBe(1);
    expect(manifests(root)).toEqual(before);
    expect(String(before[2]).match(/^\| `\.\/flags` +\|/gm)).toHaveLength(1);
  });

  it('refuses keys whose generated files are not on disk', () => {
    const root = fixture({});
    const before = manifests(root);

    const run = apply(root, ['area', 'flags', 'lib', 'yes']);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('no file at ./lib/flags/index.ts');
    expect(manifests(root)).toEqual(before);
  });

  it('writes no manifest when formatting one of them fails after the others formatted', () => {
    const root = fixture({
      ...AREA,
      '.prettierrc.json': json({
        overrides: [
          {
            files: 'README.md',
            options: { plugins: ['./refusing-plugin.mjs'], parser: 'refusing' },
          },
        ],
      }),
      'refusing-plugin.mjs': [
        'await new Promise((settle) => setTimeout(settle, 500));',
        'export const parsers = {',
        '  refusing: {',
        "    astFormat: 'refusing',",
        '    locStart: () => 0,',
        '    locEnd: () => 0,',
        "    parse: () => { throw new Error('refused'); },",
        '  },',
        '};',
        '',
      ].join('\n'),
    });
    const before = manifests(root);

    const run = apply(root, ['area', 'flags', 'lib', 'no']);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain('apply-platform-scaffold: no manifest was written:');
    expect(manifests(root)).toEqual(before);
  });

  it('prints its usage and exits 2 without a kind and a name', () => {
    const run = apply(fixture({}), ['area']);

    expect(run.status).toBe(2);
    expect(run.stderr).toContain('usage: apply-platform-scaffold.ts area <name>');
  });
});
