import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { type BaselineReport, sliceBaseline } from './mutation-baseline';
import { shardMutateFiles } from './mutation-scope.mjs';

/** Fixed path; never taken from argv so it stays path-injection safe. */
const BASELINE = resolve(process.cwd(), 'reports', 'mutation-baseline.json');

function shardSetting(name: string): number {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative integer; got "${process.env[name] ?? ''}".`);
  }
  return value;
}

const total = shardSetting('MUTATION_SHARD_TOTAL');
const index = shardSetting('MUTATION_SHARD_INDEX');
const incrementalFile = resolve(process.cwd(), 'reports', `stryker-incremental-${index}.json`);

/** The baseline the cache restored, or none. A corrupt one is not reused: the shard runs cold. */
function restoredBaseline(): BaselineReport | undefined {
  if (!existsSync(BASELINE)) return undefined;
  try {
    return JSON.parse(readFileSync(BASELINE, 'utf8')) as BaselineReport;
  } catch (error) {
    console.warn(`Ignoring the restored baseline, which is not valid JSON: ${String(error)}`);
    return undefined;
  }
}

const baseline = restoredBaseline();
if (baseline !== undefined) {
  const files: readonly string[] = (await shardMutateFiles(total, index)) ?? [];
  const slice = sliceBaseline(baseline, files);
  writeFileSync(incrementalFile, JSON.stringify(slice));
  console.log(
    `Shard ${index} of ${total}: ${Object.keys(slice.files).length} of its ${files.length} file(s) ` +
      `have reusable results in the baseline.`
  );
} else {
  console.log(`Shard ${index} of ${total}: no incremental baseline was restored; it runs cold.`);
}
