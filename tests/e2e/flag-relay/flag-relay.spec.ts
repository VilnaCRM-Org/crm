import type { Page, Request, Response } from '@playwright/test';

import { buildCredentials } from '@tests/builders';
import fillInput from '@tests/e2e/utils/fill-input';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { t } from '@tests/e2e/utils/initialize-localization';
import {
  expectSignInErrorCardWithoutRetry,
  signInErrorMessages,
} from '@tests/e2e/utils/sign-in-result-card';
import { stubSignIn } from '@tests/e2e/utils/two-factor-responses';

/**
 * The app of the cluster image in a real browser with a real relay beside it (S28.3;
 * docs/feature-flags.md). scripts/ci/test-image-e2e.sh starts both and mounts the endpoint. The app
 * declares no flag yet, so what is proved is the one request, its answer, and that nothing breaks
 * without it.
 */
const EVALUATE_PATH = '/ofrep/v1/evaluate/flags';
const RELAY = '**/ofrep/**';

const emailPlaceholder: string = t('sign_in.form.email_input.placeholder');
const passwordPlaceholder: string = t('sign_in.form.password_input.placeholder');
const submitLabel: string = t('sign_in.form.submit_button');
const credentials = buildCredentials();

/** The endpoint that is mounted into the image, so no port is written down twice. */
async function relayOrigin(page: Page): Promise<string> {
  const config = await page.locator('#app-runtime-config').textContent();

  return new URL((JSON.parse(config ?? '') as { flagsEndpoint: string }).flagsEndpoint).origin;
}

function recordRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.on('request', (request) => requests.push(request));

  return requests;
}

/** Without a session the first submit of a form loads the container, and with it the relay. */
async function submitSignIn(page: Page): Promise<void> {
  await fillInput(page.getByPlaceholder(emailPlaceholder), credentials.email);
  await fillInput(page.getByPlaceholder(passwordPlaceholder), credentials.password);
  await page.locator('button', { hasText: submitLabel }).click();
}

const isEvaluation = (response: Response): boolean =>
  new URL(response.url()).pathname === EVALUATE_PATH && response.request().method() === 'POST';

test.describe('The app beside a flag relay', { tag: ['@flag-relay'] }, () => {
  test('reads booleans with one request and asks the relay for nothing else', async ({ page }) => {
    const requests = recordRequests(page);
    // The fixture refuses every POST without a stub. This one only reads, so it goes to the relay.
    await page.route(`**${EVALUATE_PATH}`, (route) => route.continue());
    await stubSignIn(page, ['locked']);
    await page.goto('/sign-in');
    const relay = await relayOrigin(page);
    const answer = page.waitForResponse(isEvaluation);

    await submitSignIn(page);

    const response = await answer;
    const { flags } = (await response.json()) as { flags: { key: string; value: unknown }[] };
    expect(response.status()).toBe(200);
    expect(flags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'crm.slice-on', value: true }),
        expect.objectContaining({ key: 'crm.slice-off', value: false }),
      ])
    );
    expect(response.request().postDataJSON()).toEqual({
      context: { targetingKey: expect.stringMatching(/^[0-9a-f-]{36}$/), app: 'crm' },
    });
    await expectSignInErrorCardWithoutRetry(page, signInErrorMessages.locked);
    expect(
      requests
        .filter((request) => new URL(request.url()).origin === relay)
        .map((request) => `${request.method()} ${new URL(request.url()).pathname}`)
    ).toEqual([`POST ${EVALUATE_PATH}`]);
  });

  test('lets the browser ask from the origin of the app', async ({ page, request, baseURL }) => {
    await page.goto('/sign-in');
    // Playwright answers the preflight of a routed page itself, so the relay is asked directly.
    const preflight = await request.fetch(`${await relayOrigin(page)}${EVALUATE_PATH}`, {
      method: 'OPTIONS',
      headers: {
        origin: new URL(baseURL ?? '').origin,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type',
      },
    });
    const headers = preflight.headers();

    expect(preflight.ok()).toBe(true);
    expect(headers['access-control-allow-origin']).toBe('*');
    expect(headers['access-control-allow-methods']).toContain('POST');
    expect(headers['access-control-allow-headers']).toContain('content-type');
  });

  test.describe('without an answer', () => {
    // The browser itself names a request that CORS blocks. The app logs nothing.
    test.use({ allowedConsoleErrors: [/^Access to fetch at '[^']+\/ofrep\/v1\/evaluate\/flags'/] });

    test('signs in when the relay does not allow the origin of the app', async ({ page }) => {
      let asked = 0;
      await page.route(RELAY, async (route) => {
        asked += 1;
        await route.fulfill({
          json: { flags: [{ key: 'crm.slice-on', value: true }] },
          headers: { 'access-control-allow-origin': 'https://other.example' },
        });
      });
      await stubSignIn(page, ['locked']);
      await page.goto('/sign-in');
      const blocked = page.waitForEvent('requestfailed', (request) =>
        request.url().endsWith(EVALUATE_PATH)
      );

      await submitSignIn(page);

      await blocked;
      await expectSignInErrorCardWithoutRetry(page, signInErrorMessages.locked);
      expect(asked).toBe(1);
    });

    test('signs in when the relay is down', async ({ page }) => {
      let asked = 0;
      await page.route(RELAY, async (route) => {
        asked += 1;
        await route.abort('connectionrefused');
      });
      await stubSignIn(page, ['locked']);
      await page.goto('/sign-in');

      await submitSignIn(page);

      await expectSignInErrorCardWithoutRetry(page, signInErrorMessages.locked);
      await expect.poll(() => asked).toBe(1);
    });
  });
});
