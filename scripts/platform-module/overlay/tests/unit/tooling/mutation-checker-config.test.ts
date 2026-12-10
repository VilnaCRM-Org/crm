import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const KILL_SWITCH_MINUTES = 15;

interface MutationSources {
  workflow: string;
  stryker: string;
}

const read = (file: string): string => fs.readFileSync(path.join(repoRoot, file), 'utf-8');

const realSources = (): MutationSources => ({
  workflow: read('.github/workflows/mutation.yml'),
  stryker: read('stryker.config.mjs'),
});

const shardJob = (workflow: string): string =>
  workflow.slice(workflow.indexOf('\n  shard:'), workflow.indexOf('\n  mutation:'));

const SHARD_RESULT_GUARD = "needs.shard.result != 'success'";
const MERGE_ALWAYS_RUNS = '\n    if: always()\n';

const mergeJobHeader = (merge: string): string => merge.slice(0, merge.indexOf('\n    steps:'));

const mergeGuardsShardResult = (workflow: string): boolean => {
  const merge = workflow.slice(workflow.indexOf('\n  mutation:'));
  const guard = merge.indexOf(SHARD_RESULT_GUARD);
  const runsAfterFailedShard = mergeJobHeader(merge).includes(MERGE_ALWAYS_RUNS);
  return runsAfterFailedShard && guard >= 0 && guard < merge.indexOf('make mutation ');
};

const GUARD_STEP_START = '      - name: Fail if any mutation shard did not succeed\n';
const MERGE_RUN_LINE = /^ {8}run: make mutation [^\n]*\n/m;

const moveGuardAfterMerge = (workflow: string): string => {
  const start = workflow.indexOf(GUARD_STEP_START);
  const step = workflow.slice(start, workflow.indexOf('      - name: ', start + 1));
  return workflow.replace(step, '').replace(MERGE_RUN_LINE, (line) => `${line}\n${step}`);
};

const matrixIndexes = (workflow: string): number[] =>
  (/index: \[([^\]]*)\]/.exec(workflow)?.[1] ?? '')
    .split(',')
    .map((value) => Number.parseInt(value.trim(), 10))
    .filter((value) => !Number.isNaN(value));

const shardTotals = (workflow: string): number[] =>
  Array.from(workflow.matchAll(/MUTATION_SHARD_TOTAL=(\d+)/g), (match) => Number(match[1]));

const mutationFindings = ({ workflow, stryker }: MutationSources): string[] => {
  const indexes = matrixIndexes(workflow);
  const totals = shardTotals(workflow);
  const findings: string[] = [];
  if (indexes.join() !== indexes.map((_, position) => position).join() || indexes.length === 0) {
    findings.push('the shard matrix is not 0 to total - 1');
  }
  if (totals.length < 2 || totals.some((total) => total !== indexes.length)) {
    findings.push(`the shard totals ${totals.join(', ')} differ from the ${indexes.length} shards`);
  }
  if (!new RegExp(`timeout-minutes: ${KILL_SWITCH_MINUTES}\\n`).test(shardJob(workflow))) {
    findings.push(`the shard kill switch is not ${KILL_SWITCH_MINUTES} minutes`);
  }
  if (!mergeGuardsShardResult(workflow)) {
    findings.push('the merge does not fail before scoring when a shard did not succeed');
  }
  if (!stryker.includes('thresholds: { high: 100, low: 100, break: 100 }')) {
    findings.push('the Stryker break is not 100');
  }
  return findings;
};

describe('the mutation gate copy (Story 8.3 AC 3, RP-10, G8)', () => {
  it('runs shards 0 to total - 1 at the 15-minute kill switch and break 100', () => {
    expect(matrixIndexes(realSources().workflow).length).toBeGreaterThan(0);
    expect(mutationFindings(realSources())).toEqual([]);
  });

  it('accepts a raised shard count when the matrix and every total move together', () => {
    const { workflow, stryker } = realSources();
    const count = matrixIndexes(workflow).length + 4;
    const raised = workflow
      .replace(
        /index: \[[^\]]*\]/,
        `index: [${Array.from({ length: count }, (_, i) => i).join(', ')}]`
      )
      .replace(/MUTATION_SHARD_TOTAL=\d+/g, `MUTATION_SHARD_TOTAL=${count}`);
    expect(mutationFindings({ workflow: raised, stryker })).toEqual([]);
  });

  it('fails a raised kill switch, a lowered break and a total the matrix does not follow', () => {
    const { workflow, stryker } = realSources();
    const shard = shardJob(workflow);
    expect(
      mutationFindings({
        workflow: workflow
          .replace(shard, shard.replace('timeout-minutes: 15', 'timeout-minutes: 30'))
          .replace(/MUTATION_SHARD_TOTAL=(\d+)/, 'MUTATION_SHARD_TOTAL=99'),
        stryker: stryker.replace('break: 100', 'break: 90'),
      })
    ).toEqual([
      `the shard totals 99, ${matrixIndexes(workflow).length} differ from the ${
        matrixIndexes(workflow).length
      } shards`,
      'the shard kill switch is not 15 minutes',
      'the Stryker break is not 100',
    ]);
  });

  it('fails a merge job that would score the reports of a shard that did not succeed', () => {
    const { workflow, stryker } = realSources();
    expect(
      mutationFindings({ workflow: workflow.replace(SHARD_RESULT_GUARD, 'true'), stryker })
    ).toEqual(['the merge does not fail before scoring when a shard did not succeed']);
  });

  it('fails a merge job that is skipped, not failed, when a shard did not succeed', () => {
    const { workflow, stryker } = realSources();
    const header = mergeJobHeader(workflow.slice(workflow.indexOf('\n  mutation:')));
    expect(header).toContain(MERGE_ALWAYS_RUNS);
    const skipped = workflow.replace(header, header.replace(MERGE_ALWAYS_RUNS, '\n'));
    expect(skipped).not.toContain(MERGE_ALWAYS_RUNS);
    expect(mutationFindings({ workflow: skipped, stryker })).toEqual([
      'the merge does not fail before scoring when a shard did not succeed',
    ]);
  });

  it('fails a merge job whose shard guard runs only after the reports are scored', () => {
    const { workflow, stryker } = realSources();
    const moved = moveGuardAfterMerge(workflow);
    expect(workflow).toContain(GUARD_STEP_START);
    expect(moved).not.toBe(workflow);
    expect(moved).toContain(SHARD_RESULT_GUARD);
    expect(mutationFindings({ workflow: moved, stryker })).toEqual([
      'the merge does not fail before scoring when a shard did not succeed',
    ]);
  });
});
