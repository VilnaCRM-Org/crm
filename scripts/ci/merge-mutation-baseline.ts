import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { type BaselineReport, mergeBaseline } from './mutation-baseline';

const SHARD_FILE = /^mutation-shard-\d+\.json$/;

/** Fixed paths; never taken from argv so they stay path-injection safe. */
const REPORTS_DIR = resolve(process.cwd(), 'reports', 'mutation');
const BASELINE = resolve(process.cwd(), 'reports', 'mutation-baseline.json');

function readJson(file: string): BaselineReport {
  return JSON.parse(readFileSync(file, 'utf8')) as BaselineReport;
}

/** The baseline the cache restored, or none. A corrupt one is not reused: the shards run cold. */
function previousBaseline(): BaselineReport | undefined {
  if (!existsSync(BASELINE)) return undefined;
  try {
    return readJson(BASELINE);
  } catch (error) {
    console.warn(`Ignoring the restored baseline, which is not valid JSON: ${String(error)}`);
    return undefined;
  }
}

function shardReports(): BaselineReport[] {
  const names = existsSync(REPORTS_DIR) ? readdirSync(REPORTS_DIR) : [];
  return names
    .filter((name) => SHARD_FILE.test(name))
    .sort((a, b) => a.localeCompare(b, 'en'))
    .map((name) => readJson(join(REPORTS_DIR, name)));
}

const previous = previousBaseline();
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
