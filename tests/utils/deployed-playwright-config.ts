import path from 'node:path';

import { defineConfig, devices } from '@playwright/test';
import { config as dotenvConfig } from 'dotenv';
import { expand as dotenvExpand } from 'dotenv-expand';

/**
 * The Playwright config of the browser suites on a deployed site (S18.7; docs/serving.md).
 * scripts/ci/deployed-suite.sh passes it with `--config` and sets DEPLOYED_SITE_URL after it has
 * checked the address. The Makefile exports SITE_URL to every recipe, so that name could not tell
 * these runs from all others.
 *
 * Only tagged specs run: `@deployed` needs neither a mock server nor the preloaded-auth seed, which
 * a published image does not have. `@prod-safe` also submits no form.
 */
const siteUrl = process.env.DEPLOYED_SITE_URL?.trim();

if (!siteUrl) throw new Error('DEPLOYED_SITE_URL is not set: run scripts/ci/deployed-suite.sh');

const root = path.resolve(__dirname, '../..');

// The specs read the addresses of the build. The tracked file, because the values in a local `.env`
// must not change a run on a published site.
dotenvExpand(dotenvConfig({ path: path.join(root, '.env.example'), quiet: true }));

const reports = path.resolve(
  root,
  process.env.DEPLOYED_REPORTS?.trim() || 'reports/deployed/playwright'
);
const executablePath = process.env.CHROME_PATH?.trim();
const launchOptions = executablePath ? { executablePath } : {};
const onlyReading = process.env.DEPLOYED_PROD_SAFE === '1';

export default defineConfig({
  testMatch: ['**/*.spec.ts'],
  grep: onlyReading ? /(?=.*@deployed)(?=.*@prod-safe)/ : /@deployed/,
  forbidOnly: true,
  retries: 0,
  // A public site is not a load target, and Cloudflare counts requests by address.
  workers: 2,
  fullyParallel: true,
  // A missing baseline is a failure. It is never recorded from the site under test.
  updateSnapshots: 'none',
  reporter: [['list'], ['html', { open: 'never', outputFolder: `${reports}/html` }]],
  outputDir: `${reports}/output`,
  use: {
    baseURL: siteUrl,
    ignoreHTTPSErrors: false,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'deployed-e2e',
      testDir: path.join(root, 'tests/e2e'),
      testIgnore: '**/mobile/**',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
    {
      name: 'deployed-mobile',
      testDir: path.join(root, 'tests/e2e/mobile'),
      use: { ...devices['Pixel 7'], launchOptions },
    },
    {
      name: 'deployed-visual',
      testDir: path.join(root, 'tests/visual'),
      testIgnore: '**/mobile/**',
      // The baselines of the project `chromium`.
      snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}-chromium-linux{ext}',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
    {
      // Only on a local image with a local relay (S28.3): deployed-suite.sh refuses a public site.
      name: 'flag-relay',
      testDir: path.join(root, 'tests/e2e/flag-relay'),
      grep: /@flag-relay/,
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
  ],
});
