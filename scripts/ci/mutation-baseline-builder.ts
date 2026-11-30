import type {
  BaselineFile,
  BaselineMutant,
  BaselineReport,
  BaselineTest,
  BaselineTestFile,
} from './mutation-baseline-types';

/** Stryker's own identity for a test: file, start position, name. */
function testKey(testFile: string, test: BaselineTest): string {
  const start = test.location?.start ?? { line: 0, column: 0 };
  return `${testFile}@${start.line}:${start.column}\n${test.name}`;
}

/** Every test file a file's mutants point at, through the report that holds it. */
export function referencedTestFiles(
  file: BaselineFile,
  owners: ReadonlyMap<string, string>
): Set<string> {
  const referenced = new Set<string>();
  for (const mutant of file.mutants) {
    for (const id of [...(mutant.coveredBy ?? []), ...(mutant.killedBy ?? [])]) {
      const owner = owners.get(id);
      if (owner !== undefined) referenced.add(owner);
    }
  }
  return referenced;
}

/** Map each test id of a report to the test file that declares it. */
export function testFileById(report: BaselineReport): Map<string, string> {
  const owners = new Map<string, string>();
  for (const [testFile, entry] of Object.entries(report.testFiles ?? {})) {
    for (const test of entry.tests) owners.set(test.id, testFile);
  }
  return owners;
}

/**
 * Builds the union: test files and tests are deduplicated by Stryker's key and renumbered, and each
 * source file keeps the mutants of the one report it came from with their test ids rewritten.
 */
export class BaselineBuilder {
  private readonly files: Record<string, BaselineFile> = {};

  private readonly testFiles = new Map<
    string,
    { source?: string; tests: Map<string, BaselineTest> }
  >();

  private readonly idByKey = new Map<string, string>();

  public hasFile(name: string): boolean {
    return name in this.files;
  }

  public testSource(testFile: string): string | undefined {
    return this.testFiles.get(testFile)?.source;
  }

  public hasTestFile(testFile: string): boolean {
    return this.testFiles.has(testFile);
  }

  /**
   * Add a report's test files (only those in `only`, when given), returning its old test id to new
   * test id map.
   */
  public addTests(report: BaselineReport, only?: ReadonlySet<string>): Map<string, string> {
    const remap = new Map<string, string>();
    for (const [testFile, entry] of Object.entries(report.testFiles ?? {})) {
      if (only !== undefined && !only.has(testFile)) continue;
      const merged = this.testFiles.get(testFile) ?? { tests: new Map<string, BaselineTest>() };
      if (merged.source === undefined && entry.source !== undefined) merged.source = entry.source;
      for (const test of entry.tests) {
        const key = testKey(testFile, test);
        const id = this.idByKey.get(key) ?? String(this.idByKey.size);
        this.idByKey.set(key, id);
        if (!merged.tests.has(key)) merged.tests.set(key, { ...test, id });
        remap.set(test.id, id);
      }
      this.testFiles.set(testFile, merged);
    }
    return remap;
  }

  /** Add one source file with its mutants' test ids rewritten through `remap`. */
  public addFile(name: string, file: BaselineFile, remap: ReadonlyMap<string, string>): void {
    const rewrite = (ids: string[] | undefined): string[] | undefined =>
      ids?.flatMap((id) => {
        const mapped = remap.get(id);
        return mapped === undefined ? [] : [mapped];
      });
    this.files[name] = {
      ...file,
      mutants: file.mutants.map((mutant) => {
        const rewritten: BaselineMutant = { ...mutant };
        const coveredBy = rewrite(mutant.coveredBy);
        const killedBy = rewrite(mutant.killedBy);
        if (coveredBy !== undefined) rewritten.coveredBy = coveredBy;
        if (killedBy !== undefined) rewritten.killedBy = killedBy;
        return rewritten;
      }),
    };
  }

  public build(template: BaselineReport): BaselineReport {
    const testFiles: Record<string, BaselineTestFile> = {};
    for (const name of [...this.testFiles.keys()].sort()) {
      const entry = this.testFiles.get(name);
      if (entry === undefined) continue;
      testFiles[name] = {
        ...(entry.source === undefined ? {} : { source: entry.source }),
        tests: [...entry.tests.values()],
      };
    }
    const files: Record<string, BaselineFile> = {};
    for (const name of Object.keys(this.files).sort()) {
      const file = this.files[name];
      if (file !== undefined) files[name] = file;
    }
    return { ...template, files, testFiles };
  }

  public get testCount(): number {
    return this.idByKey.size;
  }
}
