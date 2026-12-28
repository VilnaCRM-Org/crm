import type { Page } from '@playwright/test';

import {
  signInToSettings,
  stubProfile,
} from '@tests/e2e/modules/user/features/settings/utils/profile-stub';
import {
  expectErrorOutcome,
  expectSuccessOutcome,
  noticeClose,
  text,
} from '@tests/e2e/modules/user/features/settings/utils/settings-page';
import {
  CALLBACK,
  cancelUnlinkButton,
  confirmUnlinkButton,
  countOf,
  linkButton,
  openSocialLinks,
  type SocialLinkCall,
  type SocialLinkReplies,
  type SocialLinkStartProblem,
  START,
  stubSocialLinks,
  unlinkButton,
  unlinkRow,
} from '@tests/e2e/modules/user/features/settings/utils/social-links-page';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { t } from '@tests/e2e/utils/initialize-localization';
import { expectNextTabStop } from '@tests/utils/a11y/keyboard';

const GOOGLE = { provider: 'Google' };

const failureOf = (kind: string): string => t(`settings.social.failures.${kind}`, GOOGLE);

const RELAY_FAILURES: readonly (readonly [string, string])[] = [
  ['link_session_ended', 'expired'],
  ['provider_unavailable', 'unavailable'],
  ['unexpected_result', 'generic'],
];

const START_REFUSALS: readonly (readonly [string, SocialLinkStartProblem, string])[] = [
  ['a two-factor account', { status: 403, detail: 'Two-factor code required.' }, 'two_factor'],
  ['a rate-limited start', { status: 429, detail: 'Too many requests.' }, 'unavailable'],
  ['a rejected two-factor code', { status: 401, detail: 'Invalid two-factor code.' }, 'two_factor'],
];

const UNLINK_REFUSALS: readonly (readonly [string, string, string])[] = [
  ['REAUTHENTICATION_REQUIRED', 'Re-authentication required.', 'reauthenticate'],
  ['FORBIDDEN', 'Two-factor code required.', 'two_factor'],
  ['FORBIDDEN', 'Access Denied.', 'forbidden'],
  ['TWO_FACTOR_CODE_INVALID', 'Invalid two-factor code.', 'two_factor'],
];

async function open(page: Page, replies: SocialLinkReplies = {}): Promise<SocialLinkCall[]> {
  await signInToSettings(page);
  await stubProfile(page);
  const calls = await stubSocialLinks(page, replies);
  await openSocialLinks(page);
  return calls;
}

async function link(page: Page): Promise<void> {
  const closed = new Promise<void>((resolve) => {
    page.once('popup', (popup) => {
      popup.once('close', () => resolve());
    });
  });
  await linkButton(page, 'Google').click();
  await closed;
  await page.bringToFront();
}

test.describe('Social account linking', () => {
  test('links a provider in a popup and keeps the user on settings', async ({ page }) => {
    const calls = await open(page);

    await link(page);

    await expectSuccessOutcome(page, t('settings.social.linked', GOOGLE));
    await expect(unlinkButton(page, 'Google')).toBeVisible();
    await expect(linkButton(page, 'GitHub')).toBeVisible();
    await expect(page).toHaveURL(/\/settings$/);
    expect(calls.filter((call) => call.operation === START)).toEqual([
      { operation: START, input: { provider: 'google' } },
    ]);
    expect(calls.filter((call) => call.operation === CALLBACK)).toEqual([
      {
        operation: CALLBACK,
        input: { provider: 'google', code: 'e2e-link-code', state: 'e2e-link-state' },
      },
    ]);
  });

  test('keeps the keyboard on the tile, and returns it there once the notification closes', async ({
    page,
  }) => {
    await open(page);

    await link(page);
    await expectSuccessOutcome(page, t('settings.social.linked', GOOGLE));
    await expect(unlinkButton(page, 'Google')).toBeFocused();
    await noticeClose(page).focus();
    await page.keyboard.press('Enter');

    await expect(noticeClose(page)).toHaveCount(0);
    await expect(unlinkButton(page, 'Google')).toBeFocused();
  });

  test('explains a cancelled consent and links nothing', async ({ page }) => {
    await open(page, { result: 'cancelled' });

    await link(page);

    await expectErrorOutcome(page, failureOf('cancelled'));
    await expect(linkButton(page, 'Google')).toBeVisible();
  });

  test('explains an account that belongs to another user', async ({ page }) => {
    await open(page, { result: 'provider_account_already_linked' });

    await link(page);

    await expectErrorOutcome(page, failureOf('already_linked'));
    await expect(linkButton(page, 'Google')).toBeVisible();
  });

  test('asks for a fresh sign-in before linking and opens no provider', async ({ page }) => {
    await open(page, { startProblem: { status: 403, detail: 'Re-authentication required.' } });

    await link(page);

    await expectErrorOutcome(page, failureOf('reauthenticate'));
    await expect(linkButton(page, 'Google')).toBeVisible();
  });

  for (const [result, kind] of RELAY_FAILURES) {
    test(`explains a ${result} return and links nothing`, async ({ page }) => {
      await open(page, { result });

      await link(page);

      await expectErrorOutcome(page, failureOf(kind));
      await expect(linkButton(page, 'Google')).toBeVisible();
    });
  }

  test('shows a provider_already_linked return as linked', async ({ page }) => {
    await open(page, { result: 'provider_already_linked' });

    await link(page);

    await expectErrorOutcome(page, failureOf('provider_linked'));
    await expect(unlinkButton(page, 'Google')).toBeVisible();
    await expect(linkButton(page, 'Google')).toHaveCount(0);
  });

  test('refuses to start linking a provider that is already linked and shows it linked', async ({
    page,
  }) => {
    const calls = await open(page, {
      startProblem: {
        status: 409,
        detail: 'This provider is already linked to your account.',
        error_code: 'provider_already_linked',
      },
    });

    await link(page);

    await expectErrorOutcome(page, failureOf('provider_linked'));
    await expect(unlinkButton(page, 'Google')).toBeVisible();
    await expect(linkButton(page, 'Google')).toHaveCount(0);
    expect(countOf(calls, START)).toBe(1);
  });

  for (const [account, startProblem, kind] of START_REFUSALS) {
    test(`refuses to start linking for ${account} and opens no provider`, async ({ page }) => {
      const calls = await open(page, { startProblem });

      await link(page);

      await expectErrorOutcome(page, failureOf(kind));
      await expect(linkButton(page, 'Google')).toBeVisible();
      expect(countOf(calls, START)).toBe(1);
    });
  }

  test.describe('an unauthorized start', () => {
    test.use({
      allowedConsoleErrors: [
        /^\[JavaScript Error: "Failed to read data from the ReadableStream: “AbortError/,
      ],
    });

    test('ends the session and shows the sign-in notice when the start is unauthorized', async ({
      page,
    }) => {
      const calls = await open(page, {
        startProblem: { status: 401, detail: 'Authentication required.' },
      });

      await link(page);

      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole('status').filter({ hasText: text.sessionEnded })).toBeVisible();
      await expect(page.getByText(failureOf('generic'))).toHaveCount(0);
      await expect(page.getByText(failureOf('two_factor'))).toHaveCount(0);
      expect(countOf(calls, START)).toBe(1);
    });
  });

  test('explains a blocked popup and asks user-service nothing', async ({ page }) => {
    await page.addInitScript(() => {
      window.open = (): null => null;
    });
    const calls = await open(page);

    await linkButton(page, 'Google').click();

    await expectErrorOutcome(page, failureOf('blocked'));
    expect(countOf(calls, START)).toBe(0);
  });

  test('unlinks a provider and moves focus to its link button', async ({ page }) => {
    const calls = await open(page, { linked: ['google', 'github'] });

    await unlinkButton(page, 'Google').click();
    await confirmUnlinkButton(page, 'Google').click();

    await expectSuccessOutcome(page, t('settings.social.unlinked', GOOGLE));
    await expect(linkButton(page, 'Google')).toBeFocused();
    await expect(unlinkButton(page, 'GitHub')).toBeVisible();
    const unlinks = calls.filter((call) => call.operation === 'UnlinkSocialIdentityUser');
    expect(unlinks.map((call) => call.input)).toEqual([
      expect.objectContaining({ provider: 'google' }),
    ]);
  });

  test('asks before it unlinks, by keyboard only', async ({ page }) => {
    const calls = await open(page, { linked: ['google'] });

    await unlinkButton(page, 'Google').press('Enter');
    await expect(cancelUnlinkButton(page, 'Google')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(unlinkRow(page, 'Google')).toHaveCount(0);
    await expect(unlinkButton(page, 'Google')).toBeFocused();
    expect(countOf(calls, 'UnlinkSocialIdentityUser')).toBe(0);

    await page.keyboard.press('Enter');
    await expectNextTabStop(page, { locator: confirmUnlinkButton(page, 'Google') });
    await page.keyboard.press('Enter');

    await expectSuccessOutcome(page, t('settings.social.unlinked', GOOGLE));
    await expect(linkButton(page, 'Google')).toBeFocused();
    expect(countOf(calls, 'UnlinkSocialIdentityUser')).toBe(1);
  });

  test('explains that the last way to sign in stays linked', async ({ page }) => {
    await open(page, { linked: ['google'], unlinkError: 'LAST_SIGN_IN_METHOD' });

    await unlinkButton(page, 'Google').click();
    await confirmUnlinkButton(page, 'Google').click();

    await expectErrorOutcome(page, failureOf('last_method'));
    await expect(unlinkButton(page, 'Google')).toBeFocused();
  });

  for (const [unlinkError, unlinkMessage, kind] of UNLINK_REFUSALS) {
    test(`explains the unlink refusal ${unlinkError} "${unlinkMessage}" as ${kind}`, async ({
      page,
    }) => {
      await open(page, { linked: ['google', 'github'], unlinkError, unlinkMessage });

      await unlinkButton(page, 'Google').click();
      await confirmUnlinkButton(page, 'Google').click();

      await expectErrorOutcome(page, failureOf(kind));
      await expect(unlinkButton(page, 'Google')).toBeFocused();
    });
  }

  test('treats a provider that is already gone as unlinked', async ({ page }) => {
    const calls = await open(page, {
      linked: ['google', 'github'],
      unlinkError: 'SOCIAL_IDENTITY_NOT_FOUND',
    });

    await unlinkButton(page, 'Google').click();
    await confirmUnlinkButton(page, 'Google').click();

    await expectSuccessOutcome(page, t('settings.social.unlinked', GOOGLE));
    await expect(linkButton(page, 'Google')).toBeFocused();
    expect(countOf(calls, 'UnlinkSocialIdentityUser')).toBe(1);
  });

  test('offers no linking until the list loads, and recovers on retry', async ({ page }) => {
    const calls = await open(page, { listFailures: 1 });
    const retry = page.getByRole('button', { name: text.tryAgain, exact: true });
    await expect(retry).toBeVisible();
    await expect(linkButton(page, 'Google')).toHaveCount(0);

    await retry.click();

    await expect(linkButton(page, 'Google')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: t('settings.social.heading'), exact: true })
    ).toBeFocused();
    expect(countOf(calls, 'SocialIdentities')).toBe(2);
  });

  test('a link return never signs anyone in, even in a tab that cannot close', async ({ page }) => {
    await page.addInitScript(() => {
      window.close = (): void => undefined;
    });
    const operations: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/graphql')) operations.push(request.postData() ?? '');
    });

    await page.goto('/auth/social-link?social_link=linked&provider=google');

    await expect(
      page.getByRole('heading', { level: 1, name: t('auth.social.link_title'), exact: true })
    ).toBeFocused();
    await expect(page.getByText(t('auth.social.link_return'), { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/social-link$/);
    await expect(page.getByRole('contentinfo')).toBeVisible();
    expect(operations).toEqual([]);
  });
});
