/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

import ROUTE_PATHS from '@/routes/route-paths';
import { buildServingConfig } from '@scripts/ci/serving/serving-config.mjs';

import { loadPolicy } from '../../../scripts/security-headers';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const readRepoFile = (file: string): string => fs.readFileSync(path.join(repoRoot, file), 'utf8');

const dockerfile = readRepoFile('Dockerfile');
const policy = JSON.parse(readRepoFile('config/serving-policy.json')) as {
  root: string;
  port: number;
  requiredRuntimeConfig: string[];
  noStore: string[];
  shellRoutes: string[];
};
const stageNames = [...dockerfile.matchAll(/^FROM .+ AS (\S+)$/gm)].map(([, name]) => name);
const servingStage = dockerfile.slice(dockerfile.lastIndexOf('\nFROM ') + 1);

interface PublishJob {
  needs?: string | string[];
  if?: string;
  uses?: string;
  with?: Record<string, string>;
  secrets?: Record<string, string>;
  permissions?: Record<string, string>;
  env?: Record<string, string>;
  steps?: { name?: string; run?: string; 'continue-on-error'?: boolean }[];
  'continue-on-error'?: boolean;
}

const publish = parse(readRepoFile('.github/workflows/publish.yml')) as {
  on: { push: { branches: string[]; 'paths-ignore': string[] } };
  jobs: Record<'quality' | 'predecessor' | 'publish' | 'smoke', PublishJob>;
};

describe('the cluster image (issue #417)', () => {
  it('is the last stage, because the org workflow publishes the last stage', () => {
    expect(stageNames.at(-1)).toBe('serving');
    expect(servingStage.match(/^FROM /gm)).toHaveLength(1);
    expect(publish.jobs.publish.with).not.toHaveProperty('target');
  });

  it('runs static-web-server by digest as 65532 on port 8080 with nothing else inside', () => {
    expect(servingStage).toMatch(
      /^FROM ghcr\.io\/\S+\/static-web-server:\d+\.\d+\.\d+@sha256:[0-9a-f]{64} AS serving$/m
    );
    expect(servingStage).toContain('\nUSER 65532:65532\n');
    expect(servingStage).toContain('\nEXPOSE 8080\n');
    expect(servingStage).not.toMatch(/^RUN /m);
    expect(servingStage.match(/^COPY --from=(\S+)/gm)).toEqual([
      'COPY --from=served-root',
      'COPY --from=served-root',
    ]);
  });

  it('knows every address of the router, so a new route cannot answer 404', () => {
    const { home, notFound, ...routes } = ROUTE_PATHS;
    const expected = Object.values(routes).map((route) => route.replace(/:[^/]+/g, '*'));

    expect(home).toBe('/');
    expect(notFound).toBe('*');
    expect([...policy.shellRoutes].sort()).toEqual([...expected].sort());
  });

  // `flagsEndpoint` is optional: without it the flag relay is switched off (docs/feature-flags.md).
  it('requires at start every URL setting that a container can be given but the flag relay', () => {
    const renderer = readRepoFile('scripts/render-app-config.js');
    const settings = /const URL_SETTINGS = \[([\s\S]*?)\];/.exec(renderer)?.[1] ?? '';
    const keys = [...settings.matchAll(/key:\s*'([^']+)'/g)].map(([, key]) => key);

    expect([...policy.requiredRuntimeConfig, 'flagsEndpoint'].sort()).toEqual(keys.sort());
  });

  it('keeps the contract with the chart', () => {
    expect(policy.root).toBe('/srv/crm/site');
    expect(policy.port).toBe(8080);
    expect(policy.noStore).toEqual(['/runtime-config.js', '/version.json']);

    const config = buildServingConfig({
      policy,
      headers: loadPolicy(),
      files: ['/static/js/index.0123.js'],
    });
    expect(config).toContain('root = "/srv/crm/site"');
    expect(config).toContain('port = 8080');
    expect(config).toContain('health = true');
  });
});

describe('publishing the cluster image (issue #417)', () => {
  const { quality, predecessor, publish: push, smoke } = publish.jobs;

  it('publishes a push to main, except the release file that a publish leads to', () => {
    expect(publish.on).toEqual({
      push: { branches: ['main'], 'paths-ignore': ['deploy/chart/release.yaml'] },
    });
  });

  it('cannot publish past an unsatisfied quality gate', () => {
    expect(push.needs).toEqual(['quality', 'predecessor']);
    // A job condition with a status function, `always()` for one, would run after a failed need.
    expect(push.if).toBe("${{ vars.CRM_PUBLISH_ENABLED == 'true' }}");
    expect(smoke.needs).toBe('publish');
    expect(quality.steps?.at(-1)?.run).toBe('make ci-publish-gate');
    for (const job of [quality, predecessor, push, smoke]) {
      expect(job['continue-on-error']).toBeUndefined();
      for (const step of job.steps ?? []) expect(step['continue-on-error']).toBeUndefined();
    }
  });

  it('pins the org workflow by commit and expects the signature of that commit', () => {
    const pin =
      /^VilnaCRM-Org\/bootstrap-infrastructure\/\S+\/service-publish\.yml@([0-9a-f]{40})$/;

    expect(push.uses).toMatch(pin);
    expect(smoke.env?.SIGNER_REF).toBe(pin.exec(push.uses ?? '')?.[1]);
  });

  it('names the two environment secrets and inherits none', () => {
    expect(push.secrets).toEqual({
      COSIGN_PRIVATE_KEY: '${{ secrets.COSIGN_PRIVATE_KEY }}',
      COSIGN_PASSWORD: '${{ secrets.COSIGN_PASSWORD }}',
    });
    expect(push.permissions).toEqual({
      contents: 'read',
      packages: 'write',
      'id-token': 'write',
    });
  });
});
