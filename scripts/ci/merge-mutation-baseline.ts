import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { type BaselineReport, isBaselineReport, mergeBaseline } from './mutation-baseline';
import { restoredBaseline } from './restored-baseline';

const SHARD_FILE = /^mutation-shard-\d+\.json$/;

/** Fixed paths; never taken from argv so they stay path-injection safe. */
const REPORTS_DIR = resolve(process.cwd(), 'reports', 'mutation');
const BASELINE = resolve(process.cwd(), 'reports', 'mutation-baseline.json');

/** A shard report this run produced; one that is not a Stryker report fails the job. */
function readShardReport(file: string): BaselineReport {
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isBaselineReport(parsed)) throw new Error(`${file} is not shaped like a Stryker report.`);
  return parsed;
}

function shardReports(): BaselineReport[] {
  const names = existsSync(REPORTS_DIR) ? readdirSync(REPORTS_DIR) : [];
  return names
    .filter((name) => SHARD_FILE.test(name))
    .sort((a, b) => a.localeCompare(b, 'en'))
    .map((name) => readShardReport(join(REPORTS_DIR, name)));
}

const previous = restoredBaseline(BASELINE);
const reports = shardReports();
const { report, summary } = mergeBaseline(reports, previous, (file) =>
  existsSync(resolve(process.cwd(), file))
);
writeFileSync(BASELINE, JSON.stringify(report));
console.log(
  `Mutation incremental baseline: ${summary.fromShards} file(s) from ${reports.length} shard ` +
    `report(s), ${summary.carriedForward} carried forward from the previous baseline, ` +
    `${summary.droppedStale} dropped because a covering test file changed or the file is gone; ` +
    `${summary.tests} test(s).`
);
