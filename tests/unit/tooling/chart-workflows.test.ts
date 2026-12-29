/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const readRepoFile = (file: string): string => fs.readFileSync(path.join(repoRoot, file), 'utf8');

interface Step {
  uses?: string;
  run?: string;
  with?: Record<string, string>;
  env?: Record<string, string>;
  if?: string;
  'continue-on-error'?: boolean;
}

interface Job {
  name?: string;
  if?: string;
  permissions?: Record<string, string>;
  env?: Record<string, string>;
  steps: Step[];
  'continue-on-error'?: boolean;
  'timeout-minutes': number;
}

interface Workflow<Id extends string> {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  concurrency: { group: string; 'cancel-in-progress': boolean };
  jobs: Record<Id, Job>;
}

const readWorkflow = <Id extends string>(name: string): [string, Workflow<Id>] => {
  const text = readRepoFile(`.github/workflows/${name}`);
  return [text, parse(text) as Workflow<Id>];
};

const runsOf = (job: Job): string[] => job.steps.flatMap(({ run }) => (run ? [run] : []));

const [chartText, chartWorkflow] = readWorkflow<'chart'>('chart-testing.yml');
const [siteText, siteWorkflow] = readWorkflow<'test-site'>('deployed-site.yml');
const [uptimeText, uptimeWorkflow] = readWorkflow<'prod-site'>('uptime-check.yml');
const { chart } = chartWorkflow.jobs;
const site = siteWorkflow.jobs['test-site'];
const uptime = uptimeWorkflow.jobs['prod-site'];

describe('the chart test workflow (issue #417)', () => {
  it('runs on every pull request to main, so that its check can be required', () => {
    expect(chartWorkflow.on).toEqual({ pull_request: { branches: ['main'] } });
    expect(Object.keys(chartWorkflow.jobs)).toEqual(['chart']);
    expect(chart.if).toBeUndefined();
    expect(chart['continue-on-error']).toBeUndefined();
    for (const step of chart.steps) {
      expect(step.if).toBeUndefined();
      expect(step['continue-on-error']).toBeUndefined();
    }
  });

  it('keeps the check name that the platform requires on main', () => {
    expect(chart.name).toBe('crm chart');
  });

  it('tests the chart against the platform rules, then the scripts, through make', () => {
    const run = runsOf(chart);

    expect(run.slice(-2)).toEqual([
      'make test-chart',
      'make test-chart-scripts BATS_FORMATTER=tap',
    ]);
    expect(chart.steps.at(-2)?.env).toEqual({
      CHART_ADMISSION_CHECKER: '.bootstrap-infrastructure/scripts/platform_chart_admission.py',
    });
    expect(run.join('\n')).not.toContain('VILNA_SERVICE_CHART_DIR');
  });

  it('takes the admission rules from one commit of the platform', () => {
    const rules = chart.steps.find(({ with: input }) => input?.repository !== undefined)?.with;

    expect(rules?.repository).toBe('VilnaCRM-Org/bootstrap-infrastructure');
    expect(rules?.ref).toMatch(/^[0-9a-f]{40}$/);
    expect(rules?.path).toBe('.bootstrap-infrastructure');
  });

  it('checks each download before it is unpacked', () => {
    const install = runsOf(chart).find((run) => run.includes('get.helm.sh')) ?? '';

    expect(install.match(/^fetch "/gm)).toHaveLength(3);
    expect(install.match(/sha(?:256|512)sum --check --strict -$/gm)).toHaveLength(3);
    expect(install.lastIndexOf('--check --strict')).toBeLessThan(install.indexOf('tar -xzf'));
    expect(chart.env?.HELM_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(chart.env?.HELM_UNITTEST_SHA256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('uses the bats of bun.lock, so the host and the dev container run the same one', () => {
    const [, version = '', integrity = ''] =
      /"bats": \["bats@([\d.]+)".*"sha512-([^"]+)"\]/.exec(readRepoFile('bun.lock')) ?? [];

    expect(integrity).not.toBe('');
    expect(chart.env?.BATS_VERSION).toBe(version);
    expect(chart.env?.BATS_SHA512).toBe(Buffer.from(integrity, 'base64').toString('hex'));
  });

  it('runs every bats suite of the chart and of the site', () => {
    const suites = /^CHART_BATS_SUITES\s+= \$\(addprefix tests\/bats\/,(.+)\)$/m.exec(
      readRepoFile('Makefile')
    )?.[1];

    expect(suites?.split(' ').sort()).toEqual(
      fs
        .readdirSync(path.join(repoRoot, 'tests/bats'))
        .filter((file) =>
          /^(?:helm_|check_(?:chart_|public_api|.*_site)|deployed_|runbook_).*\.bats$/.test(file)
        )
        .sort()
    );
  });
});

describe('the check of the deployed site after a release (issue #417)', () => {
  it('starts when main gets another release record, or by hand', () => {
    expect(siteWorkflow.on).toEqual({
      push: { branches: ['main'], paths: ['deploy/chart/release.yaml'] },
      workflow_dispatch: null,
    });
  });

  it('waits less long than its job may run', () => {
    const script = readRepoFile('scripts/ci/check-released-site.sh');
    const wait = Number(/SITE_WAIT_SECONDS:-(\d+)/.exec(script)?.[1]);

    expect(runsOf(site)).toEqual(['make check-released-site']);
    expect(wait).toBeGreaterThan(40 * 60);
    expect(wait + 5 * 60).toBeLessThanOrEqual(site['timeout-minutes'] * 60);
  });
});

describe('the uptime check of the production site (issue #417)', () => {
  it('runs on a schedule or by hand, one run at a time', () => {
    expect(uptimeWorkflow.on).toEqual({
      schedule: [{ cron: '7,37 * * * *' }],
      workflow_dispatch: null,
    });
    expect(uptimeWorkflow.concurrency).toEqual({
      group: '${{ github.workflow }}',
      'cancel-in-progress': false,
    });
  });

  it('may write issues and nothing else, and gets no secret', () => {
    expect(uptimeWorkflow.permissions).toEqual({});
    expect(uptime.permissions).toEqual({ contents: 'read', issues: 'write' });
    expect(uptimeText).not.toMatch(/\bsecrets\b/);
    expect(uptime.steps[0]?.with?.['persist-credentials']).toBe(false);
  });

  it('gives the script time for every attempt', () => {
    const script = readRepoFile('scripts/ci/check-prod-site.sh');
    const setting = (name: string): number =>
      Number(new RegExp(`${name}:-(\\d+)`).exec(script)?.[1]);
    const longest =
      setting('SITE_ATTEMPTS') * (setting('SITE_CHECK_SECONDS') + 10 + setting('SITE_DELAY'));

    expect(runsOf(uptime)).toEqual(['bash scripts/ci/check-prod-site.sh']);
    expect(longest).toBeGreaterThan(0);
    expect(longest + 2 * 60).toBeLessThanOrEqual(uptime['timeout-minutes'] * 60);
  });
});

describe.each([
  ['chart-testing.yml', chartText, chartWorkflow, chart],
  ['deployed-site.yml', siteText, siteWorkflow, site],
])('%s has no right to change anything', (_name, text, workflow, job) => {
  it('reads the repository and gets no secret', () => {
    expect(workflow.permissions).toEqual({});
    expect(job.permissions).toEqual({ contents: 'read' });
    expect(text).not.toMatch(/\bsecrets\b|github\.token/);
  });

  it('leaves no credential behind in a checkout', () => {
    const checkouts = job.steps.filter(({ uses }) => uses?.startsWith('actions/checkout@'));

    expect(checkouts.length).toBeGreaterThan(0);
    for (const step of checkouts) expect(step.with?.['persist-credentials']).toBe(false);
  });
});
