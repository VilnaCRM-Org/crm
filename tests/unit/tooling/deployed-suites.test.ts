import fs from 'node:fs';
import path from 'node:path';

import { parse } from 'yaml';

/**
 * The suites on a deployed site (S18.7, docs/serving.md): what may run there, and that their floors
 * are the ones of the pull request lanes. tests/bats/deployed_suites.bats covers the targets.
 */
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const read = (file: string): string => fs.readFileSync(path.join(repoRoot, file), 'utf8');

const DEPLOYED = '@deployed';
const PROD_SAFE = '@prod-safe';
/** The number of tagged spec files. Raise it with every new one; it never goes down. */
const LEAST_TAGGED = { [DEPLOYED]: 17, [PROD_SAFE]: 14 };
const SITE = 'https://app.vilnacrmtest.com';

const specs = ['tests/e2e', 'tests/visual'].flatMap((folder) =>
  fs
    .readdirSync(path.join(repoRoot, folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.spec.ts'))
    .map((file) => path.join(folder, file))
);
const taggedWith = (tag: string): string[] => specs.filter((file) => read(file).includes(tag));

interface LighthouseConfig {
  ci: {
    collect: { url: string[]; numberOfRuns: number; settings: { skipAudits?: string[] } };
    assert: unknown;
    upload: { outputDir: string };
  };
}

function loadLighthouse(file: string, siteUrl?: string): LighthouseConfig {
  if (siteUrl) process.env.DEPLOYED_SITE_URL = siteUrl;
  let config: LighthouseConfig | undefined;
  jest.isolateModules(() => {
    config = jest.requireActual<LighthouseConfig>(path.join(repoRoot, 'lighthouse', file));
  });

  return config as LighthouseConfig;
}

describe('the suites on a deployed site', () => {
  const environment = process.env;

  beforeEach(() => {
    process.env = { ...environment };
    delete process.env.DEPLOYED_SITE_URL;
  });
  afterAll(() => {
    process.env = environment;
  });

  it.each([DEPLOYED, PROD_SAFE] as const)('never loses a spec tagged %s', (tag) => {
    expect(taggedWith(tag).length).toBeGreaterThanOrEqual(LEAST_TAGGED[tag]);
  });

  it('tags a spec prod-safe only together with deployed', () => {
    expect(taggedWith(DEPLOYED)).toEqual(expect.arrayContaining(taggedWith(PROD_SAFE)));
  });

  it.each(taggedWith(DEPLOYED))('%s cannot write to the site', (file) => {
    expect(read(file)).toMatch(
      /import .*\btest\b.* from '@tests\/e2e\/utils\/(fixtures|read-only-test)'/
    );
    expect(read(file)).not.toMatch(/import [^;]*\btest\b[^;]* from '@playwright\/test'/);
  });

  it.each(taggedWith(DEPLOYED))('%s needs no preloaded-auth seed', (file) => {
    expect(read(file)).not.toMatch(/preloaded-?auth|PRELOADED_AUTH|utils\/sign-out'/i);
  });

  it('registers the deployed projects only for an address that the script has checked', () => {
    const config = read('tests/utils/deployed-playwright-config.ts');

    expect(config).toContain('process.env.DEPLOYED_SITE_URL');
    expect(config).not.toContain('process.env.SITE_URL');
    // Local values in `.env` must not change a run on a published site.
    expect(config).toContain("path.join(root, '.env.example')");
    expect(read('playwright.config.ts')).not.toContain("name: 'deployed-");
    expect(read('playwright.config.ts')).not.toContain('DEPLOYED_SITE_URL');
  });

  it('lets no deployed browser run retry, record a baseline or accept a bad certificate', () => {
    const config = read('tests/utils/deployed-playwright-config.ts');

    expect(config).toContain('retries: 0,');
    expect(config).toContain("updateSnapshots: 'none',");
    expect(config).toContain('ignoreHTTPSErrors: false,');
    expect(config).not.toContain('disable-web-security');
  });

  it.each(['desktop', 'mobile'])('keeps every floor and the runs of Lighthouse %s', (form) => {
    const harness = loadLighthouse(`lighthouserc.${form}.js`);
    const deployed = loadLighthouse(`lighthouserc.deployed.${form}.js`, SITE);

    expect(deployed.ci.assert).toEqual(harness.ci.assert);
    expect(deployed.ci.collect.numberOfRuns).toBe(harness.ci.collect.numberOfRuns);
    expect(deployed.ci.collect.url).toHaveLength(harness.ci.collect.url.length - 1);
    expect(deployed.ci.collect.url.every((url) => url.startsWith(`${SITE}/`))).toBe(true);
    expect(deployed.ci.collect.url).not.toContain(`${SITE}/definitely-not-a-route`);
  });

  it.each(['desktop', 'mobile'])('opens no link that Lighthouse %s would redeem', (form) => {
    const { url } = loadLighthouse(`lighthouserc.deployed.${form}.js`, SITE).ci.collect;

    expect(url.filter((page) => page.includes('token='))).toEqual([
      expect.stringContaining('/password-reset?token='),
    ]);
    expect(url).toEqual(
      expect.arrayContaining(
        ['confirm-email', 'email-change/confirm', 'email-change/cancel'].map(
          (route) => `${SITE}/${route}`
        )
      )
    );
  });

  it('skips the audit for indexing on the test site only, which must not be indexed', () => {
    const skipped = (site: string): string[] | undefined =>
      loadLighthouse('lighthouserc.deployed.desktop.js', site).ci.collect.settings.skipAudits;

    expect(skipped(SITE)).toEqual(['is-crawlable']);
    expect(skipped('https://app.vilnacrm.com')).toBeUndefined();
  });

  it('audits nothing without a deployed address', () => {
    expect(() => loadLighthouse('lighthouserc.deployed.mobile.js')).toThrow('DEPLOYED_SITE_URL');
  });

  it('loads a site with the committed smoke only, and sends nothing but GET', () => {
    const smoke = read('tests/load/deployed-smoke.js');

    expect(smoke).toContain("open('config.json.dist')");
    // Not from Utils, which reads a local config.json that can name another server.
    expect(smoke).toContain('const site = __ENV.LOAD_TARGET_URL;');
    expect(smoke).not.toContain('utils/utils.js');
    expect(smoke).toContain('redirects: 0,');
    expect(smoke).toContain('thresholds: { ...floorsByKind, ...defaults.thresholds },');
    expect(smoke).toContain('insecureSkipTLSVerify: false,');
    expect(smoke).toContain('const defaults = scenarioUtils.getOptions();');
    expect(smoke).not.toMatch(/http\.(?!get\b|js)\w+\(/);
  });

  it('sets the tools up from pinned sources', () => {
    const action = parse(read('.github/actions/deployed-verify-setup/action.yml')) as {
      inputs?: unknown;
      runs: { using: string; steps: { uses?: string; run?: string }[] };
    };
    const used = action.runs.steps.flatMap(({ uses }) => uses ?? []);

    expect(action.inputs).toBeUndefined();
    expect(action.runs.using).toBe('composite');
    expect(used).not.toHaveLength(0);
    used.forEach((uses) => expect(uses).toMatch(/@[0-9a-f]{40}$/));
    expect(JSON.stringify(action)).toContain('bun install --frozen-lockfile');
  });

  it('documents every target and the folder of the reports', () => {
    const docs = read('docs/serving.md');
    const targets = read('Makefile').match(/^(?:check|test)-deployed-(?!site)[\w-]+(?=:)/gm);

    expect(targets).toHaveLength(14);
    (targets ?? [])
      .filter((target) => !target.endsWith('-prod-safe'))
      .forEach((target) => {
        expect(targets).toContain(`${target}-prod-safe`);
        expect(docs).toContain(`\`${target}\``);
      });
    expect(docs).toContain('reports/deployed');
  });
});
