import { type Page, type Route } from '@playwright/test';

import { buildEmailToken, seedFaker } from '@tests/builders';
import { stubProfile } from '@tests/e2e/modules/user/features/settings/utils/profile-stub';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { navigateClientSide, signOutToSignIn } from '@tests/e2e/utils/sign-out';
import { seedPreloadedAuthToken } from '@tests/utils/seed-preloaded-auth-token';

import { t } from '../../../../utils/initialize-localization';

seedFaker();

const GRAPHQL_URL = '**/graphql';

type Action = 'confirm_email' | 'confirm_email_change' | 'cancel_email_change';

interface ActionPage {
  readonly path: string;
  readonly operation: string;
  readonly field: string;
  readonly missingTokenBodyKey: string;
}

interface RedeemBody {
  readonly operationName?: string;
  readonly variables?: {
    readonly input?: { readonly token?: string; readonly clientMutationId?: string };
  };
}

type Answer = (route: Route) => Promise<void>;

const PAGES: Readonly<Record<Action, ActionPage>> = {
  confirm_email: {
    path: '/confirm-email',
    operation: 'ConfirmUser',
    field: 'confirmUser',
    missingTokenBodyKey: 'email_token.confirm_email.invalid_link.body_signed_in',
  },
  confirm_email_change: {
    path: '/email-change/confirm',
    operation: 'ConfirmEmailChangeUser',
    field: 'confirmEmailChangeUser',
    missingTokenBodyKey: 'email_token.confirm_email_change.invalid_link.body',
  },
  cancel_email_change: {
    path: '/email-change/cancel',
    operation: 'CancelEmailChangeUser',
    field: 'cancelEmailChangeUser',
    missingTokenBodyKey: 'email_token.cancel_email_change.invalid_link.body',
  },
};

const signInHeading: string = t('sign_in.title');
const retryLabel: string = t('email_token.actions.retry');
const signInLabel: string = t('email_token.actions.sign_in');
const settingsLabel: string = t('email_token.actions.settings');
const backLabel: string = t('password_recovery.back');

const json =
  (body: unknown, status = 200): Answer =>
  (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const redeemed = (action: Action): Answer =>
  json({ data: { [PAGES[action].field]: { clientMutationId: 'e2e' } } });

const refused = (message: string, code: string, status: number): Answer =>
  json({ data: null, errors: [{ message, extensions: { code, status } }] });

const tooMany: Answer = json({ type: 'about:blank', title: 'Too Many Requests', status: 429 }, 429);

const dropped: Answer = (route) => route.abort('failed');

async function answerRedeems(page: Page, action: Action, answers: Answer[]): Promise<RedeemBody[]> {
  const bodies: RedeemBody[] = [];
  await page.route(GRAPHQL_URL, async (route: Route) => {
    const body = route.request().postDataJSON() as RedeemBody;
    if (body.operationName !== PAGES[action].operation) return route.fallback();
    bodies.push(body);
    const answer = answers[Math.min(bodies.length, answers.length) - 1] ?? dropped;
    return answer(route);
  });
  return bodies;
}

async function expectResult(page: Page, titleKey: string, bodyKey: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: t(titleKey) })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: t(bodyKey) })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
}

for (const action of Object.keys(PAGES) as Action[]) {
  const { path, missingTokenBodyKey } = PAGES[action];

  test.describe(`${path} (${action})`, () => {
    test('redeems the token once, strips it and shows the success state', async ({ page }) => {
      const bodies = await answerRedeems(page, action, [redeemed(action)]);
      const token = buildEmailToken();

      await page.goto(`${path}?token=${token}`);

      await expectResult(
        page,
        `email_token.${action}.redeemed.title`,
        `email_token.${action}.redeemed.body`
      );
      await expect(page).toHaveURL(path);
      expect(await page.content()).not.toContain(token);
      expect(bodies).toHaveLength(1);
      expect(bodies[0]?.variables?.input?.token).toBe(token);
      await expect(page).toHaveTitle(`${t(`email_token.page_title.${action}`)} - VilnaCRM`);
    });

    test('shows the invalid-link state without a request when the token is missing', async ({
      page,
    }) => {
      const bodies = await answerRedeems(page, action, [redeemed(action)]);

      await page.goto(path);

      await expectResult(page, `email_token.${action}.invalid_link.title`, missingTokenBodyKey);
      expect(bodies).toHaveLength(0);
    });

    test('shows the rate-limited state for an HTTP 429', async ({ page }) => {
      await answerRedeems(page, action, [tooMany]);

      await page.goto(`${path}?token=${buildEmailToken()}`);

      await expectResult(page, 'email_token.rate_limited.title', 'email_token.rate_limited.body');
      await expect(page.getByRole('link', { name: signInLabel })).toHaveAttribute(
        'href',
        '/sign-in'
      );
    });

    test.describe('dropped connection', () => {
      test.use({ allowedConsoleErrors: [/^\[JavaScript Error: "Cross-Origin Request Blocked:/] });

      test('retries a dropped request with the same token from the transient state', async ({
        page,
      }) => {
        const bodies = await answerRedeems(page, action, [dropped, redeemed(action)]);
        const token = buildEmailToken();
        await page.goto(`${path}?token=${token}`);
        await expectResult(page, 'email_token.transient.title', 'email_token.transient.body');

        await page.getByRole('button', { name: retryLabel }).click();

        await expectResult(
          page,
          `email_token.${action}.redeemed.title`,
          `email_token.${action}.redeemed.body`
        );
        expect(bodies.map((body) => body.variables?.input?.token)).toEqual([token, token]);
      });
    });
  });
}

test.describe('/confirm-email refusals', () => {
  test('points a signed-out visitor with a dead link to sign-in', async ({ page }) => {
    await stubProfile(page);
    await signOutToSignIn(page);
    await answerRedeems(page, 'confirm_email', [
      refused('Token not found', 'CONFIRMATION_TOKEN_NOT_FOUND', 404),
    ]);

    await navigateClientSide(page, `/confirm-email?token=${buildEmailToken()}`);

    await expectResult(
      page,
      'email_token.confirm_email.invalid_link.title',
      'email_token.confirm_email.invalid_link.body'
    );
    await page.getByRole('link', { name: signInLabel }).click();
    await expect(page.getByRole('heading', { level: 1, name: signInHeading })).toBeVisible();
  });

  test('sends a signed-in visitor with a dead link to the settings resend', async ({ page }) => {
    await seedPreloadedAuthToken(page);
    await answerRedeems(page, 'confirm_email', [
      refused('Token not found', 'CONFIRMATION_TOKEN_NOT_FOUND', 404),
    ]);

    await page.goto(`/confirm-email?token=${buildEmailToken()}`);

    await expectResult(
      page,
      'email_token.confirm_email.invalid_link.title',
      'email_token.confirm_email.invalid_link.body_signed_in'
    );
    await expect(page.getByRole('link', { name: settingsLabel })).toHaveAttribute(
      'href',
      '/settings'
    );
  });
});

test.describe('/email-change/confirm refusals', () => {
  for (const [state, answer] of [
    ['invalid_link', refused('Token not found', 'EMAIL_CHANGE_TOKEN_NOT_FOUND', 404)],
    ['expired_link', refused('Token expired', 'EMAIL_CHANGE_TOKEN_EXPIRED', 400)],
    ['email_taken', refused('E-mail already registered', 'EMAIL_ALREADY_REGISTERED', 409)],
  ] as const) {
    test(`shows the ${state} state with a way back to settings`, async ({ page }) => {
      await answerRedeems(page, 'confirm_email_change', [answer]);

      await page.goto(`/email-change/confirm?token=${buildEmailToken()}`);

      await expectResult(
        page,
        `email_token.confirm_email_change.${state}.title`,
        `email_token.confirm_email_change.${state}.body`
      );
      await expect(page.getByRole('link', { name: settingsLabel })).toHaveAttribute(
        'href',
        '/settings'
      );
      await expect(page.getByRole('link', { name: backLabel })).toHaveAttribute('href', '/sign-in');
    });
  }

  test('ends the local session after a confirmed change without calling sign-out', async ({
    page,
  }) => {
    const signOuts: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/signout')) signOuts.push(request.url());
    });
    await seedPreloadedAuthToken(page);
    await answerRedeems(page, 'confirm_email_change', [redeemed('confirm_email_change')]);
    await page.goto(`/email-change/confirm?token=${buildEmailToken()}`);
    await expectResult(
      page,
      'email_token.confirm_email_change.redeemed.title',
      'email_token.confirm_email_change.redeemed.body'
    );

    await page.evaluate(() => {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await expect(page).toHaveURL('/sign-in');
    await expect(page.getByRole('heading', { level: 1, name: signInHeading })).toBeVisible();
    expect(signOuts).toEqual([]);
  });
});

test.describe('/email-change/cancel refusals', () => {
  test('shows the invalid link for EMAIL_CHANGE_TOKEN_NOT_FOUND', async ({ page }) => {
    await answerRedeems(page, 'cancel_email_change', [
      refused('Token not found', 'EMAIL_CHANGE_TOKEN_NOT_FOUND', 404),
    ]);

    await page.goto(`/email-change/cancel?token=${buildEmailToken()}`);

    await expectResult(
      page,
      'email_token.cancel_email_change.invalid_link.title',
      'email_token.cancel_email_change.invalid_link.body'
    );
  });
});
