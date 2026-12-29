import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { config as dotenvConfig, type DotenvConfigOutput } from 'dotenv';
import { expand as dotenvExpand } from 'dotenv-expand';

const env: DotenvConfigOutput = dotenvConfig({ quiet: true });
dotenvExpand(env);

const isDevMode = process.env.PLAYWRIGHT_DEV_MODE === '1';
const prodBaseURL = process.env.REACT_APP_PROD_CONTAINER_API_URL || 'http://localhost:3001';
const devBaseURL = process.env.WEBSITE_URL || `http://localhost:${process.env.DEV_PORT || '3000'}`;
const baseURL = isDevMode ? devBaseURL : prodBaseURL;
const devChromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH || '/usr/bin/chromium-browser';

const chromiumLaunchArgs = [
  // Required for cross-container communication in Docker test environment (for CORS)
  '--disable-web-security',
  '--disable-features=IsolateOrigins',
  '--disable-site-isolation-trials',
];

// Flake-audit toggles (#186). All three are inert unless the scheduled audit sets them, so
// the required PR lanes keep running exactly as before: zero retries (a flake is a hard red
// on a pull request), html reporter only, and no flake verdict.
const flakeRetries = Number.parseInt(process.env.PLAYWRIGHT_FLAKE_RETRIES ?? '', 10);
const retries = Number.isInteger(flakeRetries) && flakeRetries > 0 ? flakeRetries : 0;
const jsonReportFile = process.env.PLAYWRIGHT_JSON_REPORT?.trim();
// Playwright clears the html report folder and the output (trace) dir at the start of every
// run, so the audit gives each suite its own destination; otherwise the visual run would
// delete the e2e report and retry traces before the workflow can upload them.
const htmlReportFolder = process.env.PLAYWRIGHT_HTML_REPORT?.trim();
const testOutputDir = process.env.PLAYWRIGHT_OUTPUT_DIR?.trim();
const reporter: ReporterDescription[] = [
  ['html', { open: 'never', ...(htmlReportFolder ? { outputFolder: htmlReportFolder } : {}) }],
  ...(jsonReportFile ? ([['json', { outputFile: jsonReportFile }]] as ReporterDescription[]) : []),
];

const devSnapshotPathTemplate =
  'tests/visual/__snapshots__-dev/' +
  '{testFileName}-snapshots/{arg}{-projectName}{-snapshotSuffix}{ext}';

// Mobile lane (#154). Specs under a `mobile/` folder run ONLY on the mobile-device
// projects, which carry isMobile/hasTouch/DPR from the built-in descriptors; the
// desktop projects must skip them or `tap()` fails and the touch signal is lost.
// Specs under `flag-relay/` need a local relay: only `make test-image-e2e` runs them (S28.3).
const MOBILE_LANE = '**/mobile/**/*.spec.ts';
const DESKTOP_LANE_IGNORE = ['**/mobile/**', '**/flag-relay/**'];
// The gateway spec serves the site from an origin of its own, which the pages of the dev server do
// not load from, so it runs against the production build only (issue #417).
const DEV_LANE_IGNORE = [...DESKTOP_LANE_IGNORE, '**/api-gateway.spec.ts'];

// Snapshot path: relies on Playwright defaults, which match the repo convention
// of `{spec-file-name}-snapshots/{snapshot-name}-{projectName}-{platform}.png`.
// Snapshot names passed to `toHaveScreenshot('<locale>-<screen-name>')` produce
// files like `uk-desktop-chromium-linux.png` — Playwright auto-appends
// `-{projectName}-{platform}`. Any future override (e.g. dev-mode) must preserve
// this pattern so existing recorded snapshots resolve correctly.
export default defineConfig({
  testMatch: ['**/*.spec.ts'],
  fullyParallel: true,
  // CI is now passed into the playwright container via docker-compose.test.yml, so
  // forbidOnly actually binds under CI: a stray `test.only` fails the required e2e /
  // visual checks instead of silently shrinking the suite to a single test (#190).
  forbidOnly: !!process.env.CI,
  // Pinned explicit so #190 is behavior-neutral apart from forbidOnly binding.
  // Enabling CI retries (2) + on-first-retry trace capture is a deliberate follow-up,
  // reviewed alongside #144; until then retries stay 0 so no flake is retry-masked.
  // The scheduled flake audit (#186) is the one caller that opts into retries, because
  // Playwright can only classify a test as flaky when it is allowed to retry it.
  retries,
  failOnFlakyTests: process.env.PLAYWRIGHT_FAIL_ON_FLAKY === '1',
  // `workers` is left unset on purpose: Playwright's default parallelism for the dedicated
  // test container matches the suite's actual pre-#190 CI behavior (CI never reached the
  // container, so workers resolved to the default). A reviewed choice, not an accident.
  reporter,
  ...(testOutputDir ? { outputDir: testOutputDir } : {}),
  ...(isDevMode ? { snapshotPathTemplate: devSnapshotPathTemplate } : {}),
  use: {
    trace: 'on-first-retry',
    ignoreHTTPSErrors: true,
    baseURL,
  },
  projects: isDevMode
    ? [
        {
          name: 'chromium-dev',
          testIgnore: DEV_LANE_IGNORE,
          use: {
            ...devices['Desktop Chrome'],
            launchOptions: { args: chromiumLaunchArgs, executablePath: devChromiumPath },
          },
        },

        // Dev mode carries the touch E2E lane only: mobile visual baselines are
        // recorded against the production build, so `tests/visual/mobile` stays out.
        {
          name: 'mobile-chrome-dev',
          testMatch: '**/e2e/mobile/**/*.spec.ts',
          use: {
            ...devices['Pixel 7'],
            launchOptions: { args: chromiumLaunchArgs, executablePath: devChromiumPath },
          },
        },
      ]
    : [
        {
          name: 'chromium',
          testIgnore: DESKTOP_LANE_IGNORE,
          use: {
            ...devices['Desktop Chrome'],
            launchOptions: { args: chromiumLaunchArgs },
          },
        },

        {
          name: 'firefox',
          testIgnore: DESKTOP_LANE_IGNORE,
          use: { ...devices['Desktop Firefox'] },
        },

        {
          name: 'webkit',
          testIgnore: DESKTOP_LANE_IGNORE,
          use: { ...devices['Desktop Safari'] },
        },

        {
          name: 'mobile-chrome',
          testMatch: MOBILE_LANE,
          use: {
            ...devices['Pixel 7'],
            launchOptions: { args: chromiumLaunchArgs },
          },
        },

        {
          name: 'mobile-safari',
          testMatch: MOBILE_LANE,
          use: { ...devices['iPhone 14'] },
        },
      ],
});
