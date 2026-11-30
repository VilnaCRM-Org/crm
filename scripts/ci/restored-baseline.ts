import { existsSync, readFileSync } from 'node:fs';

import { type BaselineReport, isBaselineReport } from './mutation-baseline';

/**
 * The baseline the cache restored, or none. One that is not valid JSON or not shaped like a Stryker
 * report is treated as a cache miss, so the shards run cold rather than fail.
 */
export function restoredBaseline(file: string): BaselineReport | undefined {
  if (!existsSync(file)) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.warn(`Ignoring the restored baseline, which is not valid JSON: ${String(error)}`);
    return undefined;
  }
  if (isBaselineReport(parsed)) return parsed;
  console.warn('Ignoring the restored baseline, which is not shaped like a Stryker report.');
  return undefined;
}
