/** A single mutant entry in a `mutation-testing-elements` JSON report. */
export interface ReportMutant {
  status?: string;
}

/** A source file entry (the system under test) in a mutation report. */
export interface ReportFile {
  mutants?: ReportMutant[];
}

/** The subset of the `mutation-testing-elements` schema this gate reads. */
export interface MutationReport {
  files?: Record<string, ReportFile>;
}

/** Per-status mutant counts plus the derived detected/undetected/valid totals. */
export interface StatusTally {
  killed: number;
  timeout: number;
  survived: number;
  noCoverage: number;
  compileError: number;
  runtimeError: number;
  ignored: number;
  pending: number;
  detected: number;
  undetected: number;
  valid: number;
}

/** The merged score over a set of shard reports. */
export interface ScoreResult {
  tally: StatusTally;
  fileCount: number;
  mutationScore: number;
}

/** A shard report paired with the index of the shard that produced it. */
export interface IndexedShardReport {
  index: number;
  report: MutationReport;
}

/** The owned-file projection of a set of shard reports, plus how many stale entries fell away. */
export interface OwnedShardReports {
  reports: MutationReport[];
  discarded: number;
}

/**
 * Drop every file a shard does not own.
 *
 * A shard report can carry files the shard does not own: Stryker keeps every entry of its
 * incremental file for files outside its mutate scope, and before issue #409 each shard restored
 * its own index's cache, which still held files a repack had moved away. The slice step now cuts
 * the shared baseline to the shard's files, so this filter backs it up against an unsliced or stale
 * incremental file. `mergeReportFiles` keeps the first occurrence, so without this filter a status
 * decided against different source can outrank the shard that actually re-ran the file.
 */
export function ownedShardReports(
  shards: readonly IndexedShardReport[],
  ownerOf: (path: string) => number | undefined
): OwnedShardReports {
  let discarded = 0;

  const reports = shards.map(({ index, report }) => {
    const files: Record<string, ReportFile> = {};

    for (const [path, file] of Object.entries(report.files ?? {})) {
      if (ownerOf(path) === index) {
        files[path] = file;
      } else {
        discarded += 1;
      }
    }

    return { files };
  });

  return { reports, discarded };
}

/**
 * Every file the packing gave mutants to whose owning shard's report does not list it, sorted.
 *
 * Stryker reports every mutated file that has mutants, so a non-empty result means the merge packed
 * the scope differently from the shards that ran it. `ownedShardReports` would then drop those
 * files from every shard and the score would silently cover fewer files than the scope holds.
 */
export function unreportedOwnedFiles(
  shards: readonly IndexedShardReport[],
  expectedOwners: ReadonlyMap<string, number>
): string[] {
  const reported = new Map(
    shards.map(({ index, report }) => [index, new Set(Object.keys(report.files ?? {}))])
  );

  return [...expectedOwners]
    .filter(([path, index]) => !(reported.get(index)?.has(path) ?? false))
    .map(([path]) => path)
    .sort();
}

/** Union the `files` maps of every shard report, keyed by source path (first occurrence wins). */
export function mergeReportFiles(reports: readonly MutationReport[]): Map<string, ReportMutant[]> {
  const byFile = new Map<string, ReportMutant[]>();
  for (const report of reports) {
    for (const [path, file] of Object.entries(report.files ?? {})) {
      if (!byFile.has(path)) {
        byFile.set(path, file?.mutants ?? []);
      }
    }
  }
  return byFile;
}

/** Map each Stryker mutant status to its tally counter. */
const STATUS_TALLY_KEYS = new Map<string, keyof StatusTally>([
  ['Killed', 'killed'],
  ['Timeout', 'timeout'],
  ['Survived', 'survived'],
  ['NoCoverage', 'noCoverage'],
  ['CompileError', 'compileError'],
  ['RuntimeError', 'runtimeError'],
  ['Ignored', 'ignored'],
]);

/** Tally mutant statuses across the merged source files and derive detected/undetected/valid. */
export function tallyMutants(mutantsByFile: ReadonlyMap<string, ReportMutant[]>): StatusTally {
  const tally: StatusTally = {
    killed: 0,
    timeout: 0,
    survived: 0,
    noCoverage: 0,
    compileError: 0,
    runtimeError: 0,
    ignored: 0,
    pending: 0,
    detected: 0,
    undetected: 0,
    valid: 0,
  };

  for (const mutants of mutantsByFile.values()) {
    for (const mutant of mutants) {
      const key = mutant.status === undefined ? undefined : STATUS_TALLY_KEYS.get(mutant.status);
      if (key === undefined) {
        tally.pending += 1;
      } else {
        tally[key] += 1;
      }
    }
  }

  tally.detected = tally.killed + tally.timeout;
  tally.undetected = tally.survived + tally.noCoverage;
  tally.valid = tally.detected + tally.undetected;
  return tally;
}

/** Mutation score (`detected / valid * 100`), or `NaN` when there are no valid mutants. */
export function mutationScore(tally: StatusTally): number {
  return tally.valid > 0 ? (tally.detected / tally.valid) * 100 : Number.NaN;
}

/** Merge shard reports and compute the overall mutation score. */
export function scoreReports(reports: readonly MutationReport[]): ScoreResult {
  const byFile = mergeReportFiles(reports);
  const tally = tallyMutants(byFile);
  return { tally, fileCount: byFile.size, mutationScore: mutationScore(tally) };
}
