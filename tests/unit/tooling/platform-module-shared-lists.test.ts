import fs from 'fs';
import os from 'os';
import path from 'path';

import { platformRuntimeImports } from '@tests/utils/platform-module-overlay-snapshot';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const listDir = path.join(repoRoot, 'scripts/platform-module');
const PLATFORM_TEST_ROOTS = ['tests/unit/platform', 'tests/integration/platform'];
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
const SOURCE_EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
const SHARED_UTILITY_ROOTS = ['tests/utils/', 'tests/unit/utils/'];

interface ClosureInput {
  listed: string[];
  keep: string[];
  exists: (file: string) => boolean;
  importsOf: (file: string) => string[];
  roots: string[];
}

const readList = (name: string): string[] =>
  fs.readFileSync(path.join(listDir, name), 'utf-8').split('\n').filter(Boolean);

const repoExists = (file: string): boolean => fs.existsSync(path.join(repoRoot, file));

const listFiles = (dir: string): string[] =>
  fs.existsSync(path.join(repoRoot, dir))
    ? fs
        .readdirSync(path.join(repoRoot, dir), { withFileTypes: true })
        .flatMap((entry) =>
          entry.isDirectory() ? listFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]
        )
    : [];

const resolveSource = (importer: string, specifier: string): string | null => {
  const base = specifier.startsWith('@tests/')
    ? path.join('tests', specifier.slice('@tests/'.length))
    : path.join(path.dirname(importer), specifier);
  const candidates = [base, ...SOURCE_EXTENSIONS.map((extension) => `${base}${extension}`)];
  return candidates.find((candidate) => /\.tsx?$/.test(candidate) && repoExists(candidate)) ?? null;
};

const repoImportsOf = (file: string): string[] =>
  Array.from(fs.readFileSync(path.join(repoRoot, file), 'utf-8').matchAll(SPECIFIER), (match) =>
    String(match[1])
  )
    .filter((specifier) => specifier.startsWith('.') || specifier.startsWith('@tests/'))
    .map((specifier) => resolveSource(file, specifier))
    .filter((resolved): resolved is string => resolved !== null);

const isSharedUtility = (file: string): boolean =>
  SHARED_UTILITY_ROOTS.some((root) => file.startsWith(root));

const sharedUtilities = (input: ClosureInput): string[] => {
  const seen = new Set<string>();
  const queue = input.roots.flatMap((root) => input.importsOf(root).filter(isSharedUtility));
  while (queue.length > 0) {
    const file = String(queue.shift());
    if (!seen.has(file)) {
      seen.add(file);
      queue.push(...input.importsOf(file).filter(isSharedUtility));
    }
  }
  return [...seen].sort();
};

const testUtilsFindings = (input: ClosureInput): string[] => [
  ...input.listed.filter((file) => !input.exists(file)).map((file) => `${file}: not in the tree`),
  ...input.listed
    .filter((file) => !input.keep.includes(file))
    .map((file) => `${file}: not in keep.list`),
  ...sharedUtilities(input)
    .filter((file) => !input.listed.includes(file))
    .map((file) => `${file}: imported by a platform test but not on test-utils.list`),
];

const platformTests = (): string[] =>
  PLATFORM_TEST_ROOTS.flatMap(listFiles).filter((file) => /\.tsx?$/.test(file));

const realInput = (): ClosureInput => ({
  listed: readList('test-utils.list'),
  keep: readList('keep.list'),
  exists: repoExists,
  importsOf: repoImportsOf,
  roots: platformTests(),
});

const docsTooling = (): string[] => readList('docs-tooling.list');

describe('platform-module shared test utilities (Story 8.3 AC 4, RP-29)', () => {
  it('declares the closed set the moved platform tests import', () => {
    expect(readList('test-utils.list')).toEqual([
      'tests/utils/assert-result.ts',
      'tests/utils/config-block.ts',
      'tests/utils/a11y/expect-no-a11y-violations.ts',
      'tests/utils/a11y/apply-a11y-exceptions.ts',
      'tests/utils/a11y/axe-config.ts',
      'tests/unit/utils/contrast-ratio.ts',
      'tests/unit/utils/emotion-style-rules.ts',
      'tests/unit/utils/isolated-module.ts',
      'tests/unit/utils/setup-bun-dom.ts',
    ]);
  });

  it('walks real platform tests that import shared utilities', () => {
    expect(sharedUtilities(realInput())).toEqual([
      'tests/unit/utils/contrast-ratio.ts',
      'tests/unit/utils/emotion-style-rules.ts',
      'tests/unit/utils/isolated-module.ts',
      'tests/unit/utils/setup-bun-dom.ts',
      'tests/utils/a11y/apply-a11y-exceptions.ts',
      'tests/utils/a11y/axe-config.ts',
      'tests/utils/a11y/expect-no-a11y-violations.ts',
      'tests/utils/assert-result.ts',
      'tests/utils/config-block.ts',
    ]);
  });

  it('finds every listed file in the tree and in keep.list, and no unlisted import', () => {
    expect(testUtilsFindings(realInput())).toEqual([]);
  });

  it('fails a platform test that imports an unlisted shared utility, naming it', () => {
    const input = realInput();
    expect(
      testUtilsFindings({
        ...input,
        listed: input.listed.filter((file) => file !== 'tests/utils/a11y/axe-config.ts'),
      })
    ).toEqual([
      'tests/utils/a11y/axe-config.ts: imported by a platform test but not on test-utils.list',
    ]);
  });

  it('fails a platform test that imports an unlisted tests/unit/utils helper, naming it', () => {
    const importer = 'tests/unit/platform/probe.test.ts';
    const helper = 'tests/unit/utils/x.ts';
    expect(
      testUtilsFindings({
        listed: [],
        keep: [],
        exists: () => true,
        importsOf: (file) => (file === importer ? [helper] : []),
        roots: [importer],
      })
    ).toEqual([`${helper}: imported by a platform test but not on test-utils.list`]);
  });

  it('follows a tests/unit/utils helper into the shared utility it imports', () => {
    const importer = 'tests/unit/platform/probe.test.ts';
    const helper = 'tests/unit/utils/x.ts';
    const shared = 'tests/utils/y.ts';
    const imports: Record<string, string[]> = { [importer]: [helper], [helper]: [shared] };
    expect(
      sharedUtilities({
        listed: [],
        keep: [],
        exists: () => true,
        importsOf: (file) => imports[file] ?? [],
        roots: [importer],
      })
    ).toEqual([helper, shared]);
  });

  it('fails a listed file that keep.list lacks or the tree lost, naming it', () => {
    const input = realInput();
    expect(
      testUtilsFindings({
        ...input,
        keep: input.keep.filter((file) => file !== 'tests/utils/config-block.ts'),
        exists: (file) => file !== 'tests/utils/assert-result.ts' && repoExists(file),
      })
    ).toEqual([
      'tests/utils/assert-result.ts: not in the tree',
      'tests/utils/config-block.ts: not in keep.list',
    ]);
  });

  it('keeps tests/utils/override-runtime-config.ts on neither list (R11-2)', () => {
    const file = 'tests/utils/override-runtime-config.ts';
    expect(repoExists(file)).toBe(true);
    expect(readList('test-utils.list')).not.toContain(file);
    expect(readList('keep.list')).not.toContain(file);
  });
});

describe('platform-module docs tooling copy list (Story 8.3)', () => {
  it('names every scripts/docs/*.ts file and the one helper they import', () => {
    const docs = listFiles('scripts/docs')
      .filter((file) => file.endsWith('.ts'))
      .sort();
    expect(docs.length).toBeGreaterThan(0);
    expect(docsTooling()).toEqual([...docs, 'scripts/ci/violation-table.ts']);
  });

  it('copies a set whose imports stay inside the set', () => {
    const listed = docsTooling();
    const outside = listed.flatMap(repoImportsOf).filter((file) => !listed.includes(file));
    expect(listed.flatMap(repoImportsOf)).toContain('scripts/ci/violation-table.ts');
    expect(outside).toEqual([]);
  });

  it('copies the files unchanged rather than carrying their history through keep.list', () => {
    const keep = readList('keep.list');
    expect(docsTooling().filter((file) => keep.includes(file))).toEqual([]);
  });
});

describe('platform-module counterparts of the platform-bound tooling tests (Story 8.3)', () => {
  const overlayTooling = path.join(repoRoot, 'scripts/platform-module/overlay/tests/unit/tooling');
  const crmBound = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'tests/unit/tooling/platform-bound-paths.json'), 'utf-8')
  ) as Record<string, string[]>;
  const overlayBound = JSON.parse(
    fs.readFileSync(path.join(overlayTooling, 'platform-bound-paths.json'), 'utf-8')
  ) as Record<string, string[]>;
  const counterpart = (file: string): string =>
    file === 'src/platform/package.json'
      ? 'package.json'
      : file.replace(/^src\/platform\//, 'src/');

  it('lists every crm group with its paths rebased onto the platform-module tree', () => {
    expect(Object.keys(crmBound).length).toBeGreaterThan(0);
    expect(overlayBound).toEqual(
      Object.fromEntries(
        Object.entries(crmBound).map(([group, paths]) => [group, paths.map(counterpart)])
      )
    );
  });

  it('ships one counterpart test file per group, named as the pack names it', () => {
    const tests = fs
      .readdirSync(overlayTooling)
      .filter((file) => file.endsWith('.test.ts'))
      .map((file) => file.replace(/\.test\.ts$/, ''))
      .filter((name) => name in crmBound)
      .sort();
    expect(tests).toEqual(Object.keys(crmBound).sort());
  });

  it('points every rebased path at a file the extracted tree will hold', () => {
    const exists = (file: string): boolean =>
      file === 'package.json'
        ? fs.existsSync(path.join(repoRoot, 'scripts/platform-module/overlay/package.json'))
        : repoExists(file.replace(/^src\//, 'src/platform/'));
    expect(
      Object.values(overlayBound)
        .flat()
        .filter((file) => !exists(file))
    ).toEqual([]);
  });
});

describe('platform-module runtime import scan', () => {
  const EXTENSIONS = ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'];

  it('reads the imports of every source extension and skips stories', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-imports-'));
    try {
      EXTENSIONS.forEach((extension) => {
        fs.mkdirSync(path.join(root, extension));
        fs.writeFileSync(
          path.join(root, extension, `entry.${extension}`),
          `import value from 'package-${extension}/entry';\nimport local from './local';\n`
        );
        fs.writeFileSync(
          path.join(root, extension, `entry.stories.${extension}`),
          `import story from 'story-${extension}';\n`
        );
      });

      expect(platformRuntimeImports(root)).toEqual(
        EXTENSIONS.map((extension) => `package-${extension}`).sort()
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
