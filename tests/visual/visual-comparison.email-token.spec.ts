import { expect, test, type Page, type Route } from '@playwright/test';

import { buildEmailToken, seedFaker } from '@tests/builders';
import { t } from '@tests/e2e/utils/initialize-localization';

import { currentLanguage, notFoundScreens } from './constants';
import stabilizePage from './stabilize-page';
import takeStableSnapshot from './take-stable-snapshot';

seedFaker();

type Answer = (route: Route) => Promise<void>;

interface EmailTokenShot {
  readonly name: string;
  readonly path: string;
  readonly operation: string;
  readonly answer: Answer | null;
  readonly titleKey: string;
}

const json =
  (body: unknown): Answer =>
  (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

const shots: ReadonlyArray<EmailTokenShot> = [
  {
    name: 'confirm-email-redeemed',
    path: '/confirm-email',
    operation: 'ConfirmUser',
    answer: json({ data: { confirmUser: { clientMutationId: 'visual' } } }),
    titleKey: 'email_token.confirm_email.redeemed.title',
  },
  {
    name: 'confirm-email-invalid-link',
    path: '/confirm-email',
    operation: 'ConfirmUser',
    answer: null,
    titleKey: 'email_token.confirm_email.invalid_link.title',
  },
  {
    name: 'email-change-taken',
    path: '/email-change/confirm',
    operation: 'ConfirmEmailChangeUser',
    answer: json({
      data: null,
      errors: [
        {
          message: 'E-mail already registered',
          extensions: { code: 'EMAIL_ALREADY_REGISTERED', status: 409 },
        },
      ],
    }),
    titleKey: 'email_token.confirm_email_change.email_taken.title',
  },
  {
    name: 'email-change-cancel-transient',
    path: '/email-change/cancel',
    operation: 'CancelEmailChangeUser',
    answer: (route) => route.abort('failed'),
    titleKey: 'email_token.transient.title',
  },
];

async function arrange(page: Page, shot: EmailTokenShot): Promise<string> {
  const { answer } = shot;
  if (answer === null) return shot.path;
  await page.route('**/graphql', async (route: Route) => {
    const body = route.request().postDataJSON() as { operationName?: string };
    if (body.operationName !== shot.operation) return route.fallback();
    return answer(route);
  });
  return `${shot.path}?token=${buildEmailToken()}`;
}

test.describe.parallel('E-mail token visual tests', () => {
  for (const shot of shots) {
    for (const screen of notFoundScreens) {
      test(`[email-token] ${shot.name} ${screen.name}`, async ({ page }) => {
        const url = await arrange(page, shot);
        await page.setViewportSize({ width: screen.width, height: screen.height });
        await stabilizePage(page, url);
        await expect(page.getByRole('heading', { level: 1, name: t(shot.titleKey) })).toBeVisible();

        await takeStableSnapshot(page, `${currentLanguage}_${shot.name}_${screen.name}.png`);
      });
    }
  }
});
