/**
 * One Stryker incremental report for the whole mutate scope, built from the shard reports.
 *
 * A shard used to restore the incremental report its own matrix index saved last time. When the
 * packing moved a file to another index, that file ran cold even though another shard's cache held
 * reusable results for it. The baseline keeps every file's results in one report, so a shard finds
 * them wherever the packing puts the file.
 *
 * Stryker matches tests by file, start position and name, and resolves a mutant's `coveredBy` and
 * `killedBy` ids through the report's own `testFiles`. Each shard numbers its tests from zero, so the
 * union gives every distinct test one new id and rewrites the mutants that point at it.
 */

import { BaselineBuilder, referencedTestFiles, testFileById } from './mutation-baseline-builder';
import type {
  BaselineFile,
  BaselineReport,
  BaselineTestFile,
  MergedBaseline,
} from './mutation-baseline-types';

export type {
  BaselineFile,
  BaselineMutant,
  BaselineReport,
  BaselineSummary,
  BaselineTest,
  BaselineTestFile,
  MergedBaseline,
} from './mutation-baseline-types';

/**
 * Whether a previous result may be carried forward: its file still exists and every test file its
 * mutants point at is either absent from this run or present with the same source. A result whose
 * covering test file changed was decided against tests that no longer exist; Stryker would reuse it
 * without re-running, because the baseline's test source would already be the new one.
 */
class CarryForwardPolicy {
  private readonly owners: ReadonlyMap<string, string>;

  public constructor(
    private readonly previous: BaselineReport,
    private readonly builder: BaselineBuilder,
    private readonly exists: (file: string) => boolean
  ) {
    this.owners = testFileById(previous);
  }

  public allows(name: string, file: BaselineFile): boolean {
    if (!this.exists(name)) return false;
    return [...this.testFilesOf(file)].every((testFile) => {
      if (!this.builder.hasTestFile(testFile)) return true;
      const now = this.builder.testSource(testFile) ?? '';
      return now === this.previous.testFiles?.[testFile]?.source;
    });
  }

  public testFilesOf(file: BaselineFile): Set<string> {
    return referencedTestFiles(file, this.owners);
  }
}

/** Add every shard report to the union, returning how many source files they contributed. */
function addShardReports(builder: BaselineBuilder, reports: readonly BaselineReport[]): number {
  let added = 0;
  for (const report of reports) {
    const remap = builder.addTests(report);
    for (const [name, file] of Object.entries(report.files)) {
      if (builder.hasFile(name)) continue;
      builder.addFile(name, file, remap);
      added += 1;
    }
  }
  return added;
}

/** Carry forward the previous files no shard reported, returning how many were kept and dropped. */
function carryForward(
  builder: BaselineBuilder,
  previous: BaselineReport,
  exists: (file: string) => boolean
): { carriedForward: number; droppedStale: number } {
  const policy = new CarryForwardPolicy(previous, builder, exists);
  const unreported = Object.entries(previous.files).filter(([name]) => !builder.hasFile(name));
  const carried = unreported.filter(([name, file]) => policy.allows(name, file));
  if (carried.length > 0) {
    const needed = new Set(carried.flatMap(([, file]) => [...policy.testFilesOf(file)]));
    const remap = builder.addTests(previous, needed);
    for (const [name, file] of carried) builder.addFile(name, file, remap);
  }
  return { carriedForward: carried.length, droppedStale: unreported.length - carried.length };
}

/**
 * Union this run's shard reports into one baseline, then carry forward the previous baseline's files
 * that no shard reported this time (a shard that failed or was cancelled) while their results still
 * hold. Shard reports cover disjoint files; a file reported twice keeps the first report's results.
 */
export function mergeBaseline(
  shardReports: readonly BaselineReport[],
  previous: BaselineReport | undefined,
  exists: (file: string) => boolean
): MergedBaseline {
  const builder = new BaselineBuilder();
  const fromShards = addShardReports(builder, shardReports);
  const carried =
    previous === undefined
      ? { carriedForward: 0, droppedStale: 0 }
      : carryForward(builder, previous, exists);
  const template = shardReports[0] ?? previous ?? { files: {} };
  return {
    report: builder.build(template),
    summary: { fromShards, ...carried, tests: builder.testCount },
  };
}

/**
 * The part of the baseline one shard reads: its own files, and the test files their mutants point
 * at. Stryker carries every old mutant of a file outside its mutate scope into its own report, so a
 * shard handed the whole baseline would report the whole scope.
 */
export function sliceBaseline(baseline: BaselineReport, files: readonly string[]): BaselineReport {
  const owners = testFileById(baseline);
  const sliced: Record<string, BaselineFile> = {};
  const referenced = new Set<string>();
  for (const name of files) {
    const file = baseline.files[name];
    if (file === undefined) continue;
    sliced[name] = file;
    for (const testFile of referencedTestFiles(file, owners)) referenced.add(testFile);
  }
  const testFiles: Record<string, BaselineTestFile> = {};
  for (const testFile of [...referenced].sort()) {
    const entry = baseline.testFiles?.[testFile];
    if (entry !== undefined) testFiles[testFile] = entry;
  }
  return { ...baseline, files: sliced, testFiles };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFileEntry(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.mutants) && value.mutants.every(isRecord);
}

function isTestFileEntry(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.tests) && value.tests.every(isRecord);
}

/**
 * Whether parsed JSON has the shape the merge and the slice read: `files` mapping to entries with a
 * `mutants` array, and `testFiles`, when present, mapping to entries with a `tests` array.
 */
export function isBaselineReport(value: unknown): value is BaselineReport {
  if (!isRecord(value) || !isRecord(value.files)) return false;
  if (!Object.values(value.files).every(isFileEntry)) return false;
  if (value.testFiles === undefined) return true;
  return isRecord(value.testFiles) && Object.values(value.testFiles).every(isTestFileEntry);
}
