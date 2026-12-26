import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

/**
 * The browser suites on a deployed site (S18.7; docs/serving.md). playwright.config.ts returns this
 * config when DEPLOYED_SITE_URL is set, and only scripts/ci/deployed-suite.sh sets it, after it has
 * checked the address. The Makefile exports SITE_URL to every recipe, so that name could not tell
 * these runs from all others.
 *
 * Only tagged specs run: `@deployed` needs neither a mock server nor the preloaded-auth seed, which
 * a published image does not have. `@prod-safe` also submits no form.
 */
export default function deployedConfig(siteUrl: string): PlaywrightTestConfig {
  const reports = process.env.DEPLOYED_REPORTS?.trim() || 'reports/deployed/playwright';
  const executablePath = process.env.CHROME_PATH?.trim();
  const launchOptions = executablePath ? { executablePath } : {};
  const onlyReading = process.env.DEPLOYED_PROD_SAFE === '1';

  return defineConfig({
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
        testDir: 'tests/e2e',
        testIgnore: '**/mobile/**',
        use: { ...devices['Desktop Chrome'], launchOptions },
      },
      {
        name: 'deployed-mobile',
        testDir: 'tests/e2e/mobile',
        use: { ...devices['Pixel 7'], launchOptions },
      },
      {
        name: 'deployed-visual',
        testDir: 'tests/visual',
        testIgnore: '**/mobile/**',
        // The baselines of the project `chromium`.
        snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}-chromium-linux{ext}',
        use: { ...devices['Desktop Chrome'], launchOptions },
      },
    ],
  });
}
