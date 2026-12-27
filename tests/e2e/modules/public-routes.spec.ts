import type { Page } from '@playwright/test';

import ROUTE_PATHS from '@/routes/route-paths';
import { buildCredentials, buildResetToken } from '@tests/builders';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { t } from '@tests/e2e/utils/initialize-localization';
import startSignedOut from '@tests/e2e/utils/signed-out-visitor';
import { stubSignIn } from '@tests/e2e/utils/two-factor-responses';
import expectNoAxeViolations from '@tests/utils/a11y/expect-no-axe-violations';

/**
 * What a signed-out visitor sees of every public route, with no mock server and no session, so the
 * same spec runs on a deployed site (S18.7).
 */
const BASE_TITLE = 'VilnaCRM';
const FORM = 'form button[type="submit"]';
const HEADING = 'main h1';

interface PublicRoute {
  readonly path: string;
  readonly ready: string;
}

const PUBLIC_ROUTES: readonly PublicRoute[] = [
  { path: ROUTE_PATHS.signIn, ready: FORM },
  { path: ROUTE_PATHS.signUp, ready: FORM },
  { path: ROUTE_PATHS.passwordRecovery, ready: FORM },
  { path: `${ROUTE_PATHS.passwordReset}?token=${buildResetToken()}`, ready: 'form #newPassword' },
  { path: ROUTE_PATHS.passwordReset, ready: HEADING },
  { path: ROUTE_PATHS.confirmEmail, ready: HEADING },
  { path: ROUTE_PATHS.forbidden, ready: HEADING },
  { path: ROUTE_PATHS.serverError, ready: HEADING },
  { path: '/definitely-not-a-route', ready: HEADING },
];

const PROTECTED_ROUTES = [
  ROUTE_PATHS.home,
  ROUTE_PATHS.settings,
  ROUTE_PATHS.boards,
  ROUTE_PATHS.settingsBilling,
];

const signInTitle: string = t('sign_in.title');

async function openRoute(page: Page, { path, ready }: PublicRoute): Promise<void> {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.locator(ready).first()).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
}

function readRuntimeConfig(page: Page): Promise<{ graphqlUrl?: string }> {
  return page
    .locator('#app-runtime-config')
    .evaluate((block) => JSON.parse(block.textContent ?? '{}') as { graphqlUrl?: string });
}

test.describe('Public routes without a session', { tag: ['@deployed', '@prod-safe'] }, () => {
  test.beforeEach(({ page }) => startSignedOut(page));

  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route.path.replace(/=.*/, '=…')} with one h1 and no axe violation`, async ({
      page,
    }) => {
      await openRoute(page, route);

      await expect(page).toHaveTitle(new RegExp(BASE_TITLE));
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expectNoAxeViolations(page);
    });
  }

  for (const path of PROTECTED_ROUTES) {
    test(`sends a visitor from ${path} to sign-in`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' });

      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole('heading', { level: 1, name: signInTitle })).toBeVisible();
    });
  }
});

test.describe('Runtime configuration of the served site', { tag: '@deployed' }, () => {
  test('sends the sign-in to the GraphQL address that the page was served with', async ({
    page,
  }) => {
    const credentials = buildCredentials();
    await openRoute(page, { path: ROUTE_PATHS.signIn, ready: FORM });
    const { graphqlUrl } = await readRuntimeConfig(page);
    const signIn = await stubSignIn(page, ['session'], graphqlUrl || undefined);

    await page.locator('#email').fill(credentials.email);
    await page.locator('#password').fill(credentials.password);
    await page.locator('#password').press('Enter');

    await expect.poll(() => signIn.count()).toBe(1);
    expect(signIn.calls[0]?.url).toBe(graphqlUrl || process.env.REACT_APP_GRAPHQL_URL);
  });
});
