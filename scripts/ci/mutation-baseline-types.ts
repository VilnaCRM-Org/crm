/** The parts of Stryker's JSON mutation report the incremental baseline reads and writes. */

/** A position in a source file, as the mutation report schema writes it. */
export interface ReportPosition {
  line: number;
  column: number;
}

/** A test as the mutation report schema writes it under `testFiles`. */
export interface BaselineTest {
  id: string;
  name: string;
  location?: { start: ReportPosition; end?: ReportPosition };
}

/** A test file entry: its source, which Stryker diffs, and the tests found in it. */
export interface BaselineTestFile {
  source?: string;
  tests: BaselineTest[];
}

/** A mutant entry; only the test references are rewritten, every other field is kept. */
export interface BaselineMutant {
  coveredBy?: string[];
  killedBy?: string[];
  [field: string]: unknown;
}

/** A mutated source file entry. */
export interface BaselineFile {
  source?: string;
  mutants: BaselineMutant[];
  [field: string]: unknown;
}

/** The parts of a Stryker JSON report the baseline reads and writes. */
export interface BaselineReport {
  files: Record<string, BaselineFile>;
  testFiles?: Record<string, BaselineTestFile>;
  [field: string]: unknown;
}

/** What the union kept, for the job log. */
export interface BaselineSummary {
  fromShards: number;
  carriedForward: number;
  droppedStale: number;
  tests: number;
}

/** The union and what it kept. */
export interface MergedBaseline {
  report: BaselineReport;
  summary: BaselineSummary;
}
