/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

import {
  type BaselineMutant,
  type BaselineReport,
  type BaselineTest,
  isBaselineReport,
  mergeBaseline,
  sliceBaseline,
} from '../../scripts/ci/mutation-baseline';
import { restoredBaseline } from '../../scripts/ci/restored-baseline';

function test(id: string, name: string, line = 1, column = 2): BaselineTest {
  return { id, name, location: { start: { line, column } } };
}

function mutant(id: string, coveredBy: string[], killedBy: string[] = []): BaselineMutant {
  return { id, mutatorName: 'BooleanLiteral', status: 'Killed', coveredBy, killedBy };
}

function report(
  files: Record<string, BaselineMutant[]>,
  testFiles: Record<string, { source: string; tests: BaselineTest[] }>
): BaselineReport {
  return {
    schemaVersion: '2',
    thresholds: { high: 100, low: 100 },
    files: Object.fromEntries(
      Object.entries(files).map(([name, mutants]) => [
        name,
        { language: 'typescript', source: name, mutants },
      ])
    ),
    testFiles,
  };
}

/** Resolve a mutant field's ids to `file#name` through the report's own test files. */
function resolveTests(
  baseline: BaselineReport,
  file: string,
  field: 'coveredBy' | 'killedBy'
): string[] {
  const names = new Map<string, string>();
  for (const [testFile, entry] of Object.entries(baseline.testFiles ?? {})) {
    for (const each of entry.tests) names.set(each.id, `${testFile}#${each.name}`);
  }
  return (baseline.files[file]?.mutants ?? [])
    .flatMap((each) => each[field] ?? [])
    .map((id) => names.get(id) ?? `missing:${id}`)
    .sort();
}

const everyFileExists = (): boolean => true;

const shardA = report(
  { 'src/a.ts': [mutant('1', ['0', '1'], ['1'])] },
  {
    'tests/a.test.ts': { source: 'A', tests: [test('0', 'a works')] },
    'tests/shared.test.ts': { source: 'S', tests: [test('1', 'shared works', 4)] },
  }
);
const shardB = report(
  { 'src/b.ts': [mutant('1', ['0', '1'], ['0'])] },
  {
    'tests/shared.test.ts': { source: 'S', tests: [test('0', 'shared works', 4)] },
    'tests/b.test.ts': { source: 'B', tests: [test('1', 'b works')] },
  }
);

describe('mergeBaseline', () => {
  it('keeps every file, each mutant pointing at the tests it pointed at in its shard', () => {
    const { report: baseline, summary } = mergeBaseline(
      [shardA, shardB],
      undefined,
      everyFileExists
    );

    expect(Object.keys(baseline.files)).toEqual(['src/a.ts', 'src/b.ts']);
    expect(resolveTests(baseline, 'src/a.ts', 'coveredBy')).toEqual([
      'tests/a.test.ts#a works',
      'tests/shared.test.ts#shared works',
    ]);
    expect(resolveTests(baseline, 'src/a.ts', 'killedBy')).toEqual([
      'tests/shared.test.ts#shared works',
    ]);
    expect(resolveTests(baseline, 'src/b.ts', 'coveredBy')).toEqual([
      'tests/b.test.ts#b works',
      'tests/shared.test.ts#shared works',
    ]);
    expect(resolveTests(baseline, 'src/b.ts', 'killedBy')).toEqual([
      'tests/shared.test.ts#shared works',
    ]);
    expect(summary).toEqual({ fromShards: 2, carriedForward: 0, droppedStale: 0, tests: 3 });
  });

  it('gives a test both shards ran one entry and every distinct test its own id', () => {
    const { report: baseline } = mergeBaseline([shardA, shardB], undefined, everyFileExists);
    const ids = Object.values(baseline.testFiles ?? {}).flatMap((entry) =>
      entry.tests.map((each) => each.id)
    );

    expect(baseline.testFiles?.['tests/shared.test.ts']?.tests).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(3);
  });

  it('tells two tests with the same name apart by their start position', () => {
    const twins = report(
      { 'src/t.ts': [mutant('1', ['0', '1'])] },
      { 'tests/t.test.ts': { source: 'T', tests: [test('0', 'same', 3), test('1', 'same', 9)] } }
    );

    const { report: baseline } = mergeBaseline([twins], undefined, everyFileExists);

    expect(baseline.testFiles?.['tests/t.test.ts']?.tests).toHaveLength(2);
    expect(baseline.files['src/t.ts']?.mutants[0]?.coveredBy).toHaveLength(2);
  });

  it('tells two tests at the same position with the same name apart by their file', () => {
    const lookalikes = report(
      { 'src/x.ts': [mutant('1', ['0'], ['0'])], 'src/y.ts': [mutant('1', ['1'], ['1'])] },
      {
        'tests/x.test.ts': { source: 'X', tests: [test('0', 'renders', 5)] },
        'tests/y.test.ts': { source: 'Y', tests: [test('1', 'renders', 5)] },
      }
    );

    const { report: baseline } = mergeBaseline([lookalikes], undefined, everyFileExists);

    expect(resolveTests(baseline, 'src/x.ts', 'killedBy')).toEqual(['tests/x.test.ts#renders']);
    expect(resolveTests(baseline, 'src/y.ts', 'killedBy')).toEqual(['tests/y.test.ts#renders']);
  });

  it('tells two tests with the same name on one line apart by their column', () => {
    const sameLine = report(
      { 'src/c.ts': [mutant('1', ['0', '1'])] },
      {
        'tests/c.test.ts': {
          source: 'C',
          tests: [test('0', 'same', 3, 2), test('1', 'same', 3, 30)],
        },
      }
    );

    const { report: baseline } = mergeBaseline([sameLine], undefined, everyFileExists);

    expect(baseline.testFiles?.['tests/c.test.ts']?.tests).toHaveLength(2);
    expect(new Set(baseline.files['src/c.ts']?.mutants[0]?.coveredBy).size).toBe(2);
  });

  it('keeps the first report of a file a second report repeats', () => {
    const repeat = report(
      { 'src/a.ts': [mutant('9', [], [])] },
      { 'tests/a.test.ts': { source: 'A', tests: [test('0', 'a works')] } }
    );

    const { report: baseline, summary } = mergeBaseline(
      [shardA, repeat],
      undefined,
      everyFileExists
    );

    expect(baseline.files['src/a.ts']?.mutants[0]?.id).toBe('1');
    expect(summary.fromShards).toBe(1);
  });

  it('drops an id no test file declares instead of pointing it at another test', () => {
    const dangling = report(
      { 'src/d.ts': [mutant('1', ['0', '7'], ['7'])] },
      { 'tests/d.test.ts': { source: 'D', tests: [test('0', 'd works')] } }
    );

    const { report: baseline } = mergeBaseline([dangling], undefined, everyFileExists);

    expect(resolveTests(baseline, 'src/d.ts', 'coveredBy')).toEqual(['tests/d.test.ts#d works']);
    expect(baseline.files['src/d.ts']?.mutants[0]?.killedBy).toEqual([]);
  });

  it('leaves a mutant without test references without them', () => {
    const uncovered = report({ 'src/u.ts': [{ id: '1', status: 'NoCoverage' }] }, {});

    const { report: baseline } = mergeBaseline([uncovered], undefined, everyFileExists);

    expect(baseline.files['src/u.ts']?.mutants[0]).toEqual({ id: '1', status: 'NoCoverage' });
  });

  it('keeps the report-level fields and writes an empty report from nothing', () => {
    expect(mergeBaseline([shardA], undefined, everyFileExists).report.schemaVersion).toBe('2');
    expect(mergeBaseline([], undefined, everyFileExists)).toEqual({
      report: { files: {}, testFiles: {} },
      summary: { fromShards: 0, carriedForward: 0, droppedStale: 0, tests: 0 },
    });
  });

  describe('a file no shard reported this run', () => {
    const previous = report(
      {
        'src/a.ts': [mutant('1', ['0'], ['0'])],
        'src/kept.ts': [mutant('1', ['2'], ['2'])],
        'src/alone.ts': [mutant('1', ['3'], ['3'])],
      },
      {
        'tests/a.test.ts': { source: 'old A', tests: [test('0', 'a works')] },
        'tests/kept.test.ts': { source: 'K', tests: [test('2', 'kept works')] },
        'tests/alone.test.ts': { source: 'L', tests: [test('3', 'alone works')] },
        'tests/unused.test.ts': { source: 'U', tests: [test('4', 'unused')] },
      }
    );
    const current = report(
      { 'src/b.ts': [mutant('1', ['0', '1'], ['0'])] },
      {
        'tests/kept.test.ts': { source: 'K', tests: [test('0', 'kept works')] },
        'tests/b.test.ts': { source: 'B', tests: [test('1', 'b works')] },
      }
    );

    it('carries forward results whose test files are unchanged or absent this run', () => {
      const { report: baseline, summary } = mergeBaseline([current], previous, everyFileExists);

      expect(resolveTests(baseline, 'src/kept.ts', 'killedBy')).toEqual([
        'tests/kept.test.ts#kept works',
      ]);
      expect(resolveTests(baseline, 'src/alone.ts', 'killedBy')).toEqual([
        'tests/alone.test.ts#alone works',
      ]);
      expect(baseline.testFiles?.['tests/kept.test.ts']?.tests).toHaveLength(1);
      expect(baseline.testFiles?.['tests/alone.test.ts']?.source).toBe('L');
      expect(baseline.testFiles?.['tests/a.test.ts']?.source).toBe('old A');
      expect(summary).toEqual({ fromShards: 1, carriedForward: 3, droppedStale: 0, tests: 4 });
    });

    it('keeps only the previous test files its carried results point at', () => {
      const { report: baseline } = mergeBaseline([current], previous, everyFileExists);

      expect(Object.keys(baseline.testFiles ?? {}).sort()).toEqual([
        'tests/a.test.ts',
        'tests/alone.test.ts',
        'tests/b.test.ts',
        'tests/kept.test.ts',
      ]);
    });

    it('drops a previous result whose covering test file changed since', () => {
      const changed = report(
        { 'src/b.ts': [mutant('1', ['0'], ['0'])] },
        { 'tests/a.test.ts': { source: 'new A', tests: [test('0', 'a works')] } }
      );

      const { report: baseline, summary } = mergeBaseline([changed], previous, everyFileExists);

      expect(baseline.files['src/a.ts']).toBeUndefined();
      expect(baseline.testFiles?.['tests/a.test.ts']?.source).toBe('new A');
      expect(summary).toMatchObject({ carriedForward: 2, droppedStale: 1 });
    });

    it('drops a previous result whose covering test file this run reports without a source', () => {
      const sourceless: BaselineReport = {
        files: { 'src/b.ts': { mutants: [mutant('1', ['0'])] } },
        testFiles: { 'tests/kept.test.ts': { tests: [test('0', 'kept works')] } },
      };

      const { report: baseline } = mergeBaseline([sourceless], previous, everyFileExists);

      expect(baseline.files['src/kept.ts']).toBeUndefined();
      expect(baseline.files['src/alone.ts']).toBeDefined();
    });

    it('drops a previous result whose source file is gone', () => {
      const { report: baseline, summary } = mergeBaseline(
        [current],
        previous,
        (file) => file !== 'src/alone.ts'
      );

      expect(baseline.files['src/alone.ts']).toBeUndefined();
      expect(summary.droppedStale).toBe(1);
    });

    it('lets this run replace a file the previous baseline also holds', () => {
      const rerun = report(
        { 'src/kept.ts': [mutant('5', ['0'], [])] },
        { 'tests/kept.test.ts': { source: 'K', tests: [test('0', 'kept works')] } }
      );

      const { report: baseline } = mergeBaseline([rerun], previous, everyFileExists);

      expect(baseline.files['src/kept.ts']?.mutants[0]?.id).toBe('5');
    });
  });
});

describe('sliceBaseline', () => {
  const { report: baseline } = mergeBaseline([shardA, shardB], undefined, everyFileExists);

  it('keeps only the shard files and the test files their mutants point at', () => {
    const slice = sliceBaseline(baseline, ['src/a.ts', 'src/missing.ts']);

    expect(Object.keys(slice.files)).toEqual(['src/a.ts']);
    expect(Object.keys(slice.testFiles ?? {})).toEqual(['tests/a.test.ts', 'tests/shared.test.ts']);
    expect(resolveTests(slice, 'src/a.ts', 'coveredBy')).toEqual(
      resolveTests(baseline, 'src/a.ts', 'coveredBy')
    );
    expect(slice.schemaVersion).toBe('2');
  });

  it('writes an empty slice for a shard the baseline knows nothing about', () => {
    expect(sliceBaseline(baseline, ['src/new.ts'])).toMatchObject({ files: {}, testFiles: {} });
  });
});

describe('isBaselineReport', () => {
  it('accepts a report whose files hold mutant arrays, with or without test files', () => {
    expect(isBaselineReport(shardA)).toBe(true);
    expect(isBaselineReport({ files: { 'src/a.ts': { mutants: [] } } })).toBe(true);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['an object without files', {}],
    ['files that is an array', { files: [] }],
    ['a file without mutants', { files: { 'src/a.ts': {} } }],
    ['a mutant that is not an object', { files: { 'src/a.ts': { mutants: [1] } } }],
    ['test files that is not an object', { files: {}, testFiles: [] }],
    ['a test file without tests', { files: {}, testFiles: { 't.test.ts': { source: '' } } }],
    ['a test that is not an object', { files: {}, testFiles: { 't.test.ts': { tests: ['x'] } } }],
  ])('rejects %s', (_label, value) => {
    expect(isBaselineReport(value)).toBe(false);
  });
});

describe('restoredBaseline', () => {
  const restored = (content: string): string => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'baseline-')), 'mutation-baseline.json');
    writeFileSync(file, content);
    return file;
  };

  it('reads a restored report', () => {
    expect(restoredBaseline(restored(JSON.stringify(shardA)))).toEqual(shardA);
  });

  it('treats a missing file as no baseline', () => {
    expect(restoredBaseline(path.join(tmpdir(), 'no-such-dir', 'baseline.json'))).toBeUndefined();
  });

  it('treats invalid JSON as a cache miss and says so', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(restoredBaseline(restored('{ not json'))).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^Ignoring the restored baseline, which is not valid JSON: /)
    );
    warn.mockRestore();
  });

  it('treats JSON that is not a Stryker report as a cache miss and says so', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(restoredBaseline(restored('null'))).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      'Ignoring the restored baseline, which is not shaped like a Stryker report.'
    );
    warn.mockRestore();
  });
});
