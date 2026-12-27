/**
 * @jest-environment node
 */

import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

type Job = {
  if?: string;
  uses?: string;
  needs?: string | string[];
  with?: Record<string, string>;
  steps?: { if?: string; run?: string; env?: Record<string, string> }[];
};

type Workflow = {
  on: Record<string, unknown>;
  concurrency?: { group: string; 'cancel-in-progress': string | boolean };
  jobs: Record<string, Job>;
};

const workflowsDir = path.resolve(__dirname, '../../../.github/workflows');

const readWorkflow = (file: string): Workflow =>
  parse(fs.readFileSync(path.join(workflowsDir, file), 'utf8')) as Workflow;

const NIGHTLY_SUITES = {
  mutation: 'mutation-testing.yml',
  bats: 'bats-testing.yml',
  'memory-leak': 'memory-leak-testing.yml',
  load: 'load-testing.yml',
};

/** The fast checks and the security checks: they run on a draft as well. */
const ON_DRAFTS = [
  'chart-testing.yml#chart',
  'commitlint.yml#commitlint',
  // The action accepts only `opened` and `synchronize`, so it cannot wait for `ready_for_review`.
  'image-optimization.yml#build',
  'quick-checks.yml#quick',
  'quick-checks.yml#comment',
  'security-testing.yml#analyze',
  'security-testing.yml#auth-seed-gate',
  'service-ci.yml#release',
  'service-diff.yml#manifests',
  'static-testing.yml#static',
  'supply-chain-security.yml#scan',
  'unit-testing.yml#unit',
];

/** They prove that a security gate still rejects a bad input, so they do not wait for the night. */
const SECURITY_BATS = [
  'lockfile_registries',
  'contract_diff',
  'graphql_contract_diff',
  'supply_chain',
  'supply_chain_targets',
  'security_headers',
  'ui_toolkit_signature',
];

const NOT_ON_PULL_REQUESTS = ['supply-chain-security.yml#audit'];

const pullRequestJobs = (): { id: string; job: Job; workflow: Workflow }[] =>
  fs
    .readdirSync(workflowsDir)
    .sort()
    .map((file) => ({ file, workflow: readWorkflow(file) }))
    .filter(({ workflow }) => 'pull_request' in workflow.on || 'pull_request_target' in workflow.on)
    .flatMap(({ file, workflow }) =>
      Object.entries(workflow.jobs).map(([name, job]) => ({ id: `${file}#${name}`, job, workflow }))
    )
    .filter(({ id }) => !NOT_ON_PULL_REQUESTS.includes(id));

describe('nightly suites (bootstrap-infrastructure#949)', () => {
  const nightly = readWorkflow('nightly-suites.yml');

  it('starts at 23:00 UTC, with one cold night a week, and by hand', () => {
    expect(nightly.on.schedule).toEqual([{ cron: '0 23 * * 1-6' }, { cron: '0 23 * * 0' }]);
    expect(nightly.on).toHaveProperty('workflow_dispatch');
    expect(Object.keys(nightly.on)).toHaveLength(2);
    expect(nightly.concurrency?.['cancel-in-progress']).toBe(false);
  });

  it.each(Object.entries(NIGHTLY_SUITES))('calls %s, which no other event starts', (id, file) => {
    const suite = readWorkflow(file);

    expect(nightly.jobs[id]?.uses).toBe(`./.github/workflows/${file}`);
    expect(nightly.jobs[id]?.if).toContain("needs.needed.outputs.run == 'true'");
    expect(Object.keys(suite.on)).toEqual(['workflow_call']);
    // In a called workflow `github.workflow` is the caller: a shared group would cancel the suites.
    expect(suite.concurrency).toBeUndefined();
  });

  it('runs mutation testing cold on the weekly night, whether main changed or not', () => {
    expect(nightly.jobs.mutation?.if).toContain("needs.needed.outputs.cold == 'true'");
    expect(nightly.jobs.mutation?.with).toEqual({
      cold: "${{ needs.needed.outputs.cold == 'true' }}",
    });
    expect(JSON.stringify(nightly.jobs.needed)).toContain("github.event.schedule == '0 23 * * 0'");
  });

  it('reports the result of every suite, also when one failed', () => {
    const { report } = nightly.jobs;

    expect(report?.if).toContain('always()');
    expect(report?.needs).toEqual(['needed', ...Object.keys(NIGHTLY_SUITES)]);
    for (const id of report?.needs ?? []) {
      expect(JSON.stringify(report?.steps)).toContain(`${id}=\${{ needs.${id}.result }}`);
    }
  });
});

describe('draft pull requests (bootstrap-infrastructure#949)', () => {
  const jobs = pullRequestJobs();
  const heavy = jobs.filter(({ id }) => !ON_DRAFTS.includes(id));

  it('runs the fast checks and every security check on a draft', () => {
    const always = jobs.filter(({ id }) => ON_DRAFTS.includes(id));

    expect(always.map(({ id }) => id)).toEqual(ON_DRAFTS);
    for (const { job } of always) expect(JSON.stringify(job)).not.toContain('draft');
  });

  it('starts every other workflow when the pull request becomes ready', () => {
    expect(heavy.length).toBeGreaterThan(0);
    for (const { id, workflow } of heavy) {
      const { types } = workflow.on.pull_request as { types?: string[] };

      expect([id, types]).toEqual([id, ['opened', 'synchronize', 'reopened', 'ready_for_review']]);
    }
  });

  it('runs the tests of the security gates on every pull request, with the pinned bats', () => {
    const lock = fs.readFileSync(path.resolve(workflowsDir, '../../bun.lock'), 'utf8');
    const version = /"bats": \["bats@([\d.]+)"/.exec(lock)?.[1];
    const steps = readWorkflow('quick-checks.yml').jobs.quick?.steps ?? [];
    const step = steps.find(({ run }) => run?.startsWith('npx --yes "bats@'));

    expect(step?.if).toBe('${{ !cancelled() }}');
    expect(step?.env?.BATS_VERSION).toBe(version);
    expect(step?.run?.match(/tests\/bats\/\w+\.bats/g)).toEqual(
      SECURITY_BATS.map((suite) => `tests/bats/${suite}.bats`)
    );
  });

  it('skips on a draft every heavy job that is not a required check', () => {
    const optional = heavy.filter(({ id }) => id !== 'integration-testing.yml#integration');

    expect(optional).toHaveLength(heavy.length - 1);
    for (const { id, job } of optional) {
      expect([id, job.if]).toEqual([
        id,
        expect.stringContaining('!github.event.pull_request.draft'),
      ]);
    }
  });

  it('fails the required integration check on a draft, as a skipped one counts as passed', () => {
    const integration = readWorkflow('integration-testing.yml').jobs.integration;
    const [first] = integration?.steps ?? [];

    expect(integration?.if).toBeUndefined();
    expect(first?.if).toBe('github.event.pull_request.draft');
    expect(first?.run).toContain('exit 1');
  });

  it('cancels the older run of the same pull request in every workflow', () => {
    // service-ci.yml holds one call that ends in seconds, and may hold nothing else.
    for (const { id, workflow } of jobs.filter((entry) => !entry.id.startsWith('service-ci.yml'))) {
      expect([id, workflow.concurrency?.group]).toEqual([
        id,
        expect.stringContaining('github.event.pull_request.number'),
      ]);
      expect([true, "${{ github.event_name == 'pull_request' }}"]).toContain(
        workflow.concurrency?.['cancel-in-progress']
      );
    }
  });
});
