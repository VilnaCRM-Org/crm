import type { Locator, Page, Route } from '@playwright/test';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import { buildCredentials, buildTotpCode } from '@tests/builders';
import { expectNoSecrets } from '@tests/e2e/utils/expect-no-secrets';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { t } from '@tests/e2e/utils/initialize-localization';
import {
  challengeBackOf,
  challengeBannerOf,
  challengeHeadingOf,
  challengeRetryOf,
  challengeText,
  codeCellsOf,
  confirmButtonOf,
  recoveryFieldOf,
  signInToChallenge,
  submitSignIn,
  typeCode,
  authenticatorToggleOf,
  recoveryToggleOf,
} from '@tests/e2e/utils/reach-challenge';
import { bounceFromProtectedDestination, signOutToSignIn } from '@tests/e2e/utils/sign-out';
import {
  CHALLENGE_ACCESS_TOKEN,
  SIGN_IN_PENDING_SESSION_ID,
  stubChallenge,
  stubSignIn,
} from '@tests/e2e/utils/two-factor-responses';
import waitForSettledScroll from '@tests/e2e/utils/wait-for-settled-scroll';

const PRESERVED_DESTINATION = '/?tab=deals#pipeline';
const CODE = buildTotpCode();
const RECOVERY_CODE = 'ABCD-0001';
const homeHeading: string = t('home.heading');

const credentials = buildCredentials();
const secrets = {
  sessionId: SIGN_IN_PENDING_SESSION_ID,
  code: CODE,
  token: CHALLENGE_ACCESS_TOKEN,
  password: credentials.password,
};

interface ToggleRow {
  readonly mode: string;
  readonly enter: (page: Page) => Promise<void>;
  readonly toggle: (page: Page) => Locator;
}

const TOGGLE_ROWS: readonly ToggleRow[] = [
  {
    mode: 'authenticator',
    enter: async (): Promise<void> => undefined,
    toggle: recoveryToggleOf,
  },
  {
    mode: 'recovery',
    enter: async (page): Promise<void> => {
      await recoveryToggleOf(page).click();
      await expect(recoveryFieldOf(page)).toBeFocused();
    },
    toggle: authenticatorToggleOf,
  },
];

test.describe('Sign-in challenge on /sign-in/two-factor (issue #331)', () => {
  test('a typed URL without a pending session is replaced by /sign-in with no request', async ({
    page,
  }) => {
    const signIn = await stubSignIn(page);
    const challenge = await stubChallenge(page);

    await page.goto(USER_ROUTE_PATHS.twoFactorChallenge, { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByRole('heading', { level: 1, name: t('sign_in.title') })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
    expect(signIn.count()).toBe(0);
    expect(challenge.count()).toBe(0);
  });

  test('a reload of the challenge drops it and returns to /sign-in without a notice', async ({
    page,
  }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);
    await expectNoSecrets(page, secrets);

    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
    expect(challenge.count()).toBe(0);
  });

  test('browser Back then Forward from the challenge ends on /sign-in with no request', async ({
    page,
  }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);

    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByRole('heading', { level: 1, name: t('sign_in.title') })).toBeVisible();

    await page.evaluate(() => window.history.forward());

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByRole('heading', { level: 1, name: t('sign_in.title') })).toBeVisible();
    await expect(challengeHeadingOf(page)).toHaveCount(0);
    expect(challenge.count()).toBe(0);
    await expectNoSecrets(page, secrets);
  });

  test('browser Back after a completed challenge does not render the challenge', async ({
    page,
  }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);
    await typeCode(page, CODE);
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: homeHeading })
    ).toBeVisible();

    await page.evaluate(() => window.history.back());

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByRole('heading', { level: 1, name: t('sign_in.title') })).toBeVisible();
    await expect(challengeHeadingOf(page)).toHaveCount(0);
    await expect(codeCellsOf(page)).toHaveCount(0);
    expect(challenge.count()).toBe(1);
  });

  test('shows the card and keeps the session id out of the URL, history and title', async ({
    page,
  }) => {
    await signInToChallenge(page, credentials);

    await expect(codeCellsOf(page).first()).toBeFocused();
    await expect(challengeHeadingOf(page)).toBeVisible();
    await expect(page).toHaveTitle(`${challengeText.title} - VilnaCRM`);
    await expect(page.getByText(challengeText.subtitle)).toBeVisible();
    await expect(codeCellsOf(page)).toHaveCount(6);
    await expect(confirmButtonOf(page)).toBeVisible();
    await expect(challengeBackOf(page)).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
    await expectNoSecrets(page, secrets);
  });

  test('four digits show the incomplete error, focus a cell and send nothing', async ({ page }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);

    await typeCode(page, '1234');
    await confirmButtonOf(page).click();

    await expect(page.getByText(challengeText.incomplete)).toBeVisible();
    await expect(codeCellsOf(page).nth(4)).toBeFocused();
    await expect(codeCellsOf(page).first()).toHaveAttribute('aria-invalid', 'true');
    expect(challenge.count()).toBe(0);
  });

  test('a completed code lands on the preserved target with focus on main', async ({ page }) => {
    const challenge = await stubChallenge(page);
    await stubSignIn(page, ['challenge']);
    await signOutToSignIn(page);
    await bounceFromProtectedDestination(page, PRESERVED_DESTINATION);
    await submitSignIn(page, credentials);
    await expect(challengeHeadingOf(page)).toBeVisible();

    await typeCode(page, CODE);

    await expect(page).toHaveURL(PRESERVED_DESTINATION);
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: homeHeading })
    ).toBeVisible();
    await expect(page.getByRole('main')).toBeFocused();
    expect(challenge.count()).toBe(1);
    expect(challenge.calls[0]?.authorization).toBeUndefined();
    expect(challenge.calls[0]?.variables['input']).toMatchObject({
      pendingSessionId: SIGN_IN_PENDING_SESSION_ID,
      twoFactorCode: CODE,
    });
    await expectNoSecrets(page, secrets);
  });

  test('a wrong code empties the cells, marks them invalid and refocuses the input', async ({
    page,
  }) => {
    const challenge = await stubChallenge(page, ['invalid_code']);
    await signInToChallenge(page, credentials);

    await typeCode(page, CODE);

    await expect(page.getByText(challengeText.invalidCode)).toBeVisible();
    for (const cell of await codeCellsOf(page).all()) {
      await expect(cell).toHaveValue('');
      await expect(cell).toHaveAttribute('aria-invalid', 'true');
    }
    await expect(codeCellsOf(page).first()).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.twoFactorChallenge}$`));
    expect(challenge.count()).toBe(1);
    await expectNoSecrets(page, secrets);
  });

  test('an expired session returns to /sign-in with the notice once', async ({ page }) => {
    await stubChallenge(page, ['expired_session']);
    await signInToChallenge(page, credentials);

    await typeCode(page, CODE);

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(
      page.getByRole('status').filter({ hasText: challengeText.expiredNotice })
    ).toHaveCount(1);
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page.getByPlaceholder(t('sign_in.form.email_input.placeholder'))).toHaveValue('');
    await expectNoSecrets(page, secrets);

    await page.reload({ waitUntil: 'domcontentloaded' });

    await expect(page.getByText(challengeText.expiredNotice)).toHaveCount(0);

    await page.goBack();

    await expect(page.getByRole('heading', { level: 1, name: t('sign_in.title') })).toBeVisible();
    await expect(page.getByText(challengeText.expiredNotice)).toHaveCount(0);
  });

  test('a locked account returns to /sign-in with the locked notice', async ({ page }) => {
    await stubChallenge(page, ['locked']);
    await signInToChallenge(page, credentials);

    await typeCode(page, CODE);

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    await expect(page.getByText(challengeText.lockedNotice)).toHaveCount(1);
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('a 429 shows a focused alert banner without a retry', async ({ page }) => {
    const challenge = await stubChallenge(page, ['rate_limited']);
    await signInToChallenge(page, credentials);

    await typeCode(page, CODE);

    await expect(page.getByRole('alert')).toHaveText(challengeText.rateLimited);
    await expect(challengeBannerOf(page, challengeText.rateLimited)).toBeFocused();
    await expect(challengeRetryOf(page)).toHaveCount(0);
    expect(challenge.count()).toBe(1);
    for (const [index, cell] of (await codeCellsOf(page).all()).entries()) {
      await expect(cell).toHaveValue(CODE.charAt(index));
    }
  });

  test('a 429 keeps the submit enabled and re-sends only when it is pressed', async ({ page }) => {
    const challenge = await stubChallenge(page, ['rate_limited']);
    await signInToChallenge(page, credentials);
    await typeCode(page, CODE);
    await expect(challengeBannerOf(page, challengeText.rateLimited)).toBeFocused();
    expect(challenge.count()).toBe(1);

    await expect(confirmButtonOf(page)).toBeEnabled();
    await confirmButtonOf(page).click();

    await expect.poll(() => challenge.count()).toBe(2);
  });

  test('a 503 offers a retry that sends exactly one more identical request', async ({ page }) => {
    const challenge = await stubChallenge(page, ['unavailable', 'completed']);
    await signInToChallenge(page, credentials);
    await typeCode(page, CODE);
    await expect(
      page.getByRole('alert').filter({ hasText: challengeText.transient })
    ).toBeVisible();
    expect(challenge.count()).toBe(1);

    await challengeRetryOf(page).click();

    await expect.poll(() => challenge.count()).toBe(2);
    const [first, second] = challenge.calls.map((call) => call.variables['input']);
    expect({ ...(first as object), clientMutationId: 0 }).toEqual({
      ...(second as object),
      clientMutationId: 0,
    });
  });

  test('the 503 Retry takes the shared keyboard ring', async ({ page }) => {
    await stubChallenge(page, ['unavailable']);
    await signInToChallenge(page, credentials);
    await typeCode(page, CODE);
    await expect(
      page.getByRole('alert').filter({ hasText: challengeText.transient })
    ).toBeVisible();

    await page.keyboard.press('Tab');

    const retry = challengeRetryOf(page);
    await expect(retry).toBeFocused();
    await expect(retry).toHaveCSS('outline-style', 'solid');
    await expect(retry).toHaveCSS('outline-width', '2px');
    await expect(retry).toHaveCSS('outline-color', 'rgb(64, 65, 66)');
    await expect(retry).toHaveCSS('outline-offset', '2px');
  });

  test('Назад during a request aborts it and leaves no banner on /sign-in', async ({ page }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const challenge = await stubChallenge(page, [
      async (route: Route): Promise<void> => {
        await held;
        await route.abort('failed').catch(() => undefined);
      },
    ]);
    await signInToChallenge(page, credentials);
    await typeCode(page, CODE);
    await expect.poll(() => challenge.count()).toBe(1);

    await challengeBackOf(page).click();

    await expect(page).toHaveURL(new RegExp(`${USER_ROUTE_PATHS.signIn}$`));
    release();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a recovery code completes the sign-in and leaves no trace of the code', async ({
    page,
  }) => {
    const challenge = await stubChallenge(page);
    await stubSignIn(page, ['challenge']);
    await signOutToSignIn(page);
    await bounceFromProtectedDestination(page, PRESERVED_DESTINATION);
    await submitSignIn(page, credentials);
    await expect(challengeHeadingOf(page)).toBeVisible();
    await recoveryToggleOf(page).click();
    await expect(page.getByText(challengeText.recoverySubtitle)).toBeVisible();
    await expect(recoveryFieldOf(page)).toBeFocused();

    await recoveryFieldOf(page).fill('abcd0001');
    await confirmButtonOf(page).click();

    await expect(page).toHaveURL(PRESERVED_DESTINATION);
    await expect(page.getByRole('main')).toBeFocused();
    expect(challenge.count()).toBe(1);
    expect(challenge.calls[0]?.variables['input']).toMatchObject({
      pendingSessionId: SIGN_IN_PENDING_SESSION_ID,
      twoFactorCode: RECOVERY_CODE,
    });
    await expectNoSecrets(page, { ...secrets, code: RECOVERY_CODE, typed: 'abcd0001' });
  });

  test('a malformed recovery code shows the format text and sends nothing', async ({ page }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);
    await recoveryToggleOf(page).click();

    await recoveryFieldOf(page).fill('abc-123');
    await confirmButtonOf(page).click();

    await expect(page.getByText(challengeText.recoveryFormat)).toBeVisible();
    await expect(recoveryFieldOf(page)).toHaveAttribute('aria-invalid', 'true');
    expect(challenge.count()).toBe(0);
  });

  test('a second malformed recovery code shows the format text again', async ({ page }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);
    await recoveryToggleOf(page).click();
    await recoveryFieldOf(page).fill('abc-123');
    await confirmButtonOf(page).click();
    await expect(page.getByText(challengeText.recoveryFormat)).toBeVisible();

    await recoveryFieldOf(page).fill('xyz-98');
    await confirmButtonOf(page).click();

    await expect(page.getByText(challengeText.recoveryFormat)).toBeVisible();
    await expect(recoveryFieldOf(page)).toHaveAttribute('aria-invalid', 'true');
    expect(challenge.count()).toBe(0);
  });

  test('a wrong recovery code empties the field and keeps focus in it', async ({ page }) => {
    await stubChallenge(page, ['invalid_code']);
    await signInToChallenge(page, credentials);
    await recoveryToggleOf(page).click();

    await recoveryFieldOf(page).fill('abcd0002');
    await confirmButtonOf(page).click();

    await expect(page.getByText(challengeText.recoveryInvalid)).toBeVisible();
    await expect(recoveryFieldOf(page)).toHaveValue('');
    await expect(recoveryFieldOf(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(recoveryFieldOf(page)).toBeFocused();
  });

  test('switching back restores the cells with the first one focused', async ({ page }) => {
    await signInToChallenge(page, credentials);
    await recoveryToggleOf(page).click();
    await recoveryFieldOf(page).fill('abc');

    await authenticatorToggleOf(page).click();

    await expect(codeCellsOf(page)).toHaveCount(6);
    await expect(codeCellsOf(page).first()).toBeFocused();
    await expect(codeCellsOf(page).first()).toHaveValue('');
    await expect(recoveryFieldOf(page)).toHaveCount(0);
  });

  test('switching back after a recovery format error leaves the cells valid', async ({ page }) => {
    const challenge = await stubChallenge(page);
    await signInToChallenge(page, credentials);
    await recoveryToggleOf(page).click();
    await recoveryFieldOf(page).fill('abc-123');
    await confirmButtonOf(page).click();
    await expect(page.getByText(challengeText.recoveryFormat)).toBeVisible();

    await authenticatorToggleOf(page).click();

    await expect(codeCellsOf(page)).toHaveCount(6);
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(page.getByText(challengeText.recoveryFormat)).toHaveCount(0);
    expect(challenge.count()).toBe(0);
  });

  for (const row of TOGGLE_ROWS) {
    test(`the mode toggle shows the link outline when tabbed to in ${row.mode} mode`, async ({
      page,
    }) => {
      await signInToChallenge(page, credentials);
      await row.enter(page);
      const toggle = row.toggle(page);
      await confirmButtonOf(page).focus();
      await waitForSettledScroll(page);

      await page.keyboard.press('Tab');

      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveCSS('outline-style', 'solid');
      await expect(toggle).toHaveCSS('outline-width', '2px');
      await expect(toggle).toHaveCSS('outline-color', 'rgb(0, 116, 181)');
      await expect(toggle).toHaveCSS('outline-offset', '2px');
    });
  }
});
