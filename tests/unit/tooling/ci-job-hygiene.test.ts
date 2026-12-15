/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

import YAML from 'yaml';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const readRepoFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');

interface WorkflowJob {
  'timeout-minutes'?: number;
  uses?: string;
  steps?: { name?: string; uses?: string; run?: string; with?: Record<string, unknown> }[];
}

interface Workflow {
  on?: Record<string, unknown>;
  concurrency?: { group?: string; 'cancel-in-progress'?: boolean | string };
  jobs?: Record<string, WorkflowJob>;
}

const LOCAL_WORKFLOW = /^\.\/\.github\/workflows\/([^/]+\.ya?ml)$/;

const PLATFORM_MODULE_WORKFLOWS = 'scripts/platform-module/overlay/.github/workflows';

const workflowsIn = (folder: string, prefix: string): [string, Workflow][] =>
  fs
    .readdirSync(path.join(repoRoot, folder))
    .filter((entry) => entry.endsWith('.yml') || entry.endsWith('.yaml'))
    .sort()
    .map((entry) => [
      `${prefix}${entry}`,
      YAML.parse(readRepoFile(path.join(folder, entry))) as Workflow,
    ]);

const workflows = (): [string, Workflow][] => [
  ...workflowsIn('.github/workflows', ''),
  ...workflowsIn(PLATFORM_MODULE_WORKFLOWS, `${PLATFORM_MODULE_WORKFLOWS}/`),
];

const calleeKey = (caller: string, callee: string): string =>
  caller.startsWith(`${PLATFORM_MODULE_WORKFLOWS}/`)
    ? `${PLATFORM_MODULE_WORKFLOWS}/${callee}`
    : callee;

const jobsOf = (): { file: string; id: string; job: WorkflowJob }[] =>
  workflows().flatMap(([file, workflow]) =>
    Object.entries(workflow.jobs ?? {}).map(([id, job]) => ({ file, id, job }))
  );

const isReusableWorkflowCall = (job: WorkflowJob): boolean =>
  job.uses !== undefined && LOCAL_WORKFLOW.test(job.uses);

const PR_ONLY_CANCEL = "${{ github.event_name == 'pull_request' }}";

const overlayConcurrencyFindings = (entries: [string, Workflow][]): string[] =>
  entries
    .filter(([, { on }]) => 'push' in (on ?? {}) || 'schedule' in (on ?? {}))
    .filter(([, { concurrency }]) => concurrency?.['cancel-in-progress'] !== false)
    .flatMap(([file, { concurrency }]) => [
      ...(concurrency?.['cancel-in-progress'] === PR_ONLY_CANCEL ? [] : [`${file}: cancels main`]),
      ...(concurrency?.group?.includes('-${{ github.event_name }}-') === true
        ? []
        : [`${file}: one group for every event`]),
    ]);

const releaseGuardFindings = (release: Workflow | undefined): string[] => {
  const [first] = release?.jobs?.package?.steps ?? [];
  return first?.name === 'Refuse to release from a ref other than main' &&
    first.run?.includes(`if [ "$RELEASE_REF" != 'refs/heads/main' ]; then`) === true
    ? []
    : ['autorelease.yml: publishes from a ref other than main'];
};

const overlayWorkflows = (): [string, Workflow][] => workflowsIn(PLATFORM_MODULE_WORKFLOWS, '');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

describe('CI job hygiene (issue #144)', () => {
  it('parses the known workflow count, so the guard cannot pass on an empty directory', () => {
    const overlay = workflows().filter(([file]) =>
      file.startsWith(`${PLATFORM_MODULE_WORKFLOWS}/`)
    );

    expect(workflows().length - overlay.length).toBeGreaterThanOrEqual(38);
    expect(overlay.length).toBeGreaterThanOrEqual(27);
  });

  it('fails rather than reads an empty list when a workflow folder is missing', () => {
    expect(() => workflowsIn(`${PLATFORM_MODULE_WORKFLOWS}-missing`, '')).toThrow('ENOENT');
  });

  it('bounds every job with timeout-minutes so a hung job cannot burn the 6-hour default', () => {
    const unbounded = jobsOf()
      .filter(({ job }) => !isReusableWorkflowCall(job))
      .filter(
        ({ job }) => typeof job['timeout-minutes'] !== 'number' || job['timeout-minutes'] <= 0
      )
      .map(({ file, id }) => `${file}#${id}`);

    expect(unbounded).toEqual([]);
  });

  it('exempts only calls of an in-repo workflow_call workflow; its jobs carry the bound', () => {
    const calls = jobsOf().filter(({ job }) => job.uses !== undefined);
    const byFile = new Map(workflows());

    expect(calls.length).toBeGreaterThan(0);
    for (const { file, job } of calls) {
      const callee = LOCAL_WORKFLOW.exec(job.uses ?? '')?.[1];
      const workflow = callee === undefined ? undefined : byFile.get(calleeKey(file, callee));

      expect(callee).toBeDefined();
      expect(job['timeout-minutes']).toBeUndefined();
      expect(Object.keys(workflow?.on ?? {})).toEqual(['workflow_call']);
      expect(Object.keys(workflow?.jobs ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('keeps every timeout under two hours, so a bound is not a rename of the default', () => {
    const generous = jobsOf()
      .filter(({ job }) => (job['timeout-minutes'] ?? 0) > 120)
      .map(({ file, id }) => `${file}#${id}`);

    expect(generous).toEqual([]);
  });

  it('pins the runner Node through .nvmrc on every setup-node step, never a literal', () => {
    const setupNodeSteps = jobsOf().flatMap(({ file, id, job }) =>
      (job.steps ?? [])
        .filter((step) => step.uses?.startsWith('actions/setup-node@'))
        .map((step) => ({ where: `${file}#${id}`, with: step.with ?? {} }))
    );

    expect(setupNodeSteps.length).toBeGreaterThan(0);
    for (const step of setupNodeSteps) {
      expect(step.with).not.toHaveProperty('node-version');
      expect(step.with).toHaveProperty('node-version-file', '.nvmrc');
    }
  });

  it('cancels an overlay run of main never, and a pull-request run only for a newer push', () => {
    const onMain = overlayWorkflows().filter(([, { on }]) => 'push' in (on ?? {}));

    expect(onMain.map(([file]) => file)).toEqual(
      expect.arrayContaining(['depcruise.yml', 'gitleaks.yml', 'mutation.yml', 'trivy.yml'])
    );
    expect(overlayConcurrencyFindings(overlayWorkflows())).toEqual([]);
  });

  it('fails an overlay workflow that lets a newer run cancel a push or scheduled run', () => {
    const legacy = overlayWorkflows()
      .filter(([file]) => ['gitleaks.yml', 'trivy.yml'].includes(file))
      .map(([file, workflow]): [string, Workflow] => [
        file,
        {
          ...workflow,
          concurrency: {
            group: `${file.replace('.yml', '')}-\${{ github.event.pull_request.number }}`,
            'cancel-in-progress': true,
          },
        },
      ]);

    expect(overlayConcurrencyFindings(legacy)).toEqual([
      'gitleaks.yml: cancels main',
      'gitleaks.yml: one group for every event',
      'trivy.yml: cancels main',
      'trivy.yml: one group for every event',
    ]);
  });

  it('refuses an overlay release dispatched from a ref other than main', () => {
    const release = new Map(overlayWorkflows()).get('autorelease.yml');
    const steps = release?.jobs?.package?.steps ?? [];
    const unguarded: Workflow = {
      ...release,
      jobs: { ...release?.jobs, package: { ...release?.jobs?.package, steps: steps.slice(1) } },
    };

    expect(Object.keys(release?.on ?? {})).toEqual(['push', 'workflow_dispatch']);
    expect(releaseGuardFindings(release)).toEqual([]);
    expect(releaseGuardFindings(unguarded)).toEqual([
      'autorelease.yml: publishes from a ref other than main',
    ]);
  });

  it('keeps .nvmrc, the Dockerfile base image, and engines.node on one Node version', () => {
    const nvmrc = readRepoFile('.nvmrc').trim();
    const dockerfileNode = readRepoFile('Dockerfile').match(/node:(\d+\.\d+\.\d+)-alpine/);
    const { engines } = JSON.parse(readRepoFile('package.json')) as { engines: { node: string } };

    expect(nvmrc).toMatch(/^\d+\.\d+\.\d+$/);
    expect(dockerfileNode?.[1]).toBe(nvmrc);
    expect(engines.node).toBe(`>=${nvmrc}`);
  });

  it('commits a codecov.yml whose statuses are binding rather than informational', () => {
    const codecov = YAML.parse(readRepoFile('codecov.yml')) as {
      codecov: { require_ci_to_pass: boolean };
      coverage: { status: Record<string, Record<string, { informational: boolean }>> };
    };

    expect(codecov.codecov.require_ci_to_pass).toBe(true);
    for (const statuses of Object.values(codecov.coverage.status)) {
      for (const status of Object.values(statuses)) {
        expect(status.informational).toBe(false);
      }
    }
  });

  it('leaves no fixed waitForTimeout sleep in the Playwright specs or their helpers', () => {
    const offenders = ['tests/e2e', 'tests/visual']
      .flatMap((dir) => walk(path.join(repoRoot, dir)))
      .filter((file) => file.endsWith('.ts'))
      .filter((file) => readRepoFile(path.relative(repoRoot, file)).includes('waitForTimeout('))
      .map((file) => path.relative(repoRoot, file));

    expect(offenders).toEqual([]);
  });
});
