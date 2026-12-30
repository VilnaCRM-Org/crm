import type { Locator, Page } from '@playwright/test';

import {
  buildAvatarKey,
  buildCredentials,
  buildEmailToken,
  buildFullName,
  buildUser,
  seedFaker,
} from '@tests/builders';
import {
  avatarButton,
  avatarFileInput,
  avatarMenuItem,
  avatarText,
  MOCK_PHOTO,
} from '@tests/e2e/modules/user/features/settings/utils/avatar-stub';
import {
  PROFILE_MONOGRAM,
  PROFILE_NODE,
} from '@tests/e2e/modules/user/features/settings/utils/profile-stub';
import {
  expectErrorOutcome,
  expectSuccessOutcome,
  nameField,
  saveEditedName,
} from '@tests/e2e/modules/user/features/settings/utils/settings-page';
import { linkButton } from '@tests/e2e/modules/user/features/settings/utils/social-links-page';
import type { GatewayMock } from '@tests/e2e/utils/api-gateway/gateway-mock';
import { ALLOWED_HEADERS } from '@tests/e2e/utils/api-gateway/gateway-routes';
import { expect, test } from '@tests/e2e/utils/api-gateway/gateway-test';
import {
  ACCESS_DENIED,
  INVALID_TOKEN,
  REST_ACCESS_DENIED,
} from '@tests/e2e/utils/api-gateway/user-service-stub';
import { bellOf, chipOf, sidebarSettingsOf, sidebarSignOutOf } from '@tests/e2e/utils/app-shell';
import fillInput from '@tests/e2e/utils/fill-input';
import { t } from '@tests/e2e/utils/initialize-localization';
import {
  backButtonOf,
  continueButtonOf,
  expectSignInErrorCard,
  expectSignInErrorCardWithoutRetry,
  expectSignInSuccessCard,
  retryButtonOf,
  signInErrorMessages,
} from '@tests/e2e/utils/sign-in-result-card';
import { expectSignInPage } from '@tests/e2e/utils/sign-out';

seedFaker();

const GRAPHQL_PATH = '/api/graphql';
const SIGN_OUT_PATH = '/api/signout';
const AVATAR_PATH = `${PROFILE_NODE.id}/avatar`;
const LINK_PATH = '/api/social-identities/google/link';
const GOOGLE = { provider: 'Google' };
const BEARER = /^Bearer \S+$/;

const operationsOf = (gateway: GatewayMock): (string | undefined)[] =>
  gateway.requests.map(({ operation }) => operation).filter(Boolean);

async function fillSignIn(page: Page): Promise<void> {
  const { email, password } = buildCredentials();
  await page.goto('/sign-in');
  await fillInput(page.getByPlaceholder(t('sign_in.form.email_input.placeholder')), email);
  await fillInput(page.getByPlaceholder(t('sign_in.form.password_input.placeholder')), password);
}

const submitSignIn = (page: Page): Promise<void> =>
  page.getByRole('button', { name: t('sign_in.form.submit_button'), exact: true }).click();

async function signIn(page: Page): Promise<void> {
  await fillSignIn(page);
  await submitSignIn(page);
  await expectSignInSuccessCard(page);
  await continueButtonOf(page).click();
}

async function openSettings(page: Page): Promise<void> {
  await signIn(page);
  await sidebarSettingsOf(page).click();
  await expect(nameField(page)).toHaveValue(PROFILE_NODE.initials);
}

const choosePhoto = (page: Page): Promise<void> =>
  avatarFileInput(page).setInputFiles({
    name: 'photo.webp',
    mimeType: 'image/webp',
    buffer: MOCK_PHOTO,
  });

const loadedWidthOf = (photo: Locator): Promise<number> =>
  photo.evaluate((image) => (image as HTMLImageElement).naturalWidth);

test.describe('CRM behind the public API gateway', () => {
  test('signs up after a preflight the gateway accepts', async ({ page, gateway, baseURL }) => {
    const user = buildUser();

    await page.goto('/sign-up');
    await fillInput(page.getByPlaceholder(t('sign_up.form.name_input.placeholder')), user.fullName);
    await fillInput(page.getByPlaceholder(t('sign_up.form.email_input.placeholder')), user.email);
    await fillInput(
      page.getByPlaceholder(t('sign_up.form.password_input.placeholder')),
      user.password
    );
    await page.getByRole('button', { name: t('sign_up.form.submit_button'), exact: true }).click();

    await expect(
      page.getByRole('heading', { level: 2, name: t('notifications.success.title') })
    ).toBeFocused();
    expect(gateway.preflights).toHaveLength(1);
    expect(gateway.preflights[0]).toMatchObject({
      method: 'OPTIONS',
      path: GRAPHQL_PATH,
      headers: { origin: baseURL, 'access-control-request-method': 'POST' },
    });
    const asked = String(gateway.preflights[0]?.headers['access-control-request-headers']);
    expect(ALLOWED_HEADERS).toEqual(expect.arrayContaining(asked.split(/,\s*/)));
    expect(gateway.requests).toHaveLength(1);
    expect(gateway.requests[0]).toMatchObject({
      method: 'POST',
      path: GRAPHQL_PATH,
      operation: 'CreateUser',
      headers: { 'content-type': expect.stringContaining('application/json') },
    });
  });

  test('confirms the e-mail address from the link', async ({ page, gateway }) => {
    await page.goto(`/confirm-email?token=${buildEmailToken()}`);

    await expect(
      page.getByRole('heading', { level: 1, name: t('email_token.confirm_email.redeemed.title') })
    ).toBeFocused();
    expect(operationsOf(gateway)).toEqual(['ConfirmUser']);
  });

  test('signs in, reads the account with the token and signs out', async ({
    page,
    context,
    gateway,
  }) => {
    // A cookie of the API host: only a request that includes credentials would carry it.
    await context.addCookies([{ name: 'api_session', value: 'present', url: gateway.origin }]);

    await signIn(page);

    await expect(chipOf(page)).toContainText(PROFILE_MONOGRAM);
    await expect(bellOf(page)).toBeEnabled();
    expect(operationsOf(gateway)).toEqual(['SignInUser', 'CurrentUser']);
    const [signInCall, accountCall] = gateway.requests;
    expect(signInCall?.headers.authorization).toBeUndefined();
    expect(accountCall?.headers.authorization).toMatch(BEARER);
    expect([signInCall?.headers.cookie, accountCall?.headers.cookie]).toEqual([
      undefined,
      undefined,
    ]);

    await sidebarSignOutOf(page).click();

    await expectSignInPage(page);
    // The gateway has no route for the notification stream, so the CRM must not ask for one.
    expect(gateway.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      `POST ${GRAPHQL_PATH}`,
      `POST ${GRAPHQL_PATH}`,
      `POST ${SIGN_OUT_PATH}`,
    ]);
    expect(gateway.requests.at(-1)?.headers).toMatchObject({
      authorization: expect.stringMatching(BEARER),
      cookie: 'api_session=present',
    });
  });

  test('ends the session on a 401 and says so', async ({ page, gateway, userService }) => {
    userService.answer('CurrentUser', INVALID_TOKEN);
    userService.answer('RefreshTokenUser', INVALID_TOKEN);

    await signIn(page);

    await expectSignInPage(page);
    await expect(page.getByText(t('sign_in.notices.session_ended'), { exact: true })).toBeVisible();
    expect(operationsOf(gateway)).toEqual(['SignInUser', 'CurrentUser', 'RefreshTokenUser']);
  });

  test('names the missing access when user-service refuses a photo', async ({
    page,
    gateway,
    userService,
  }) => {
    userService.answer(AVATAR_PATH, REST_ACCESS_DENIED);
    await openSettings(page);

    await choosePhoto(page);

    await expectErrorOutcome(page, t('settings.avatar.failures.forbidden'));
    await expect(avatarButton(page)).toBeEnabled();
    await expect(page.getByText(avatarText.uploaded)).toHaveCount(0);
    expect(gateway.requests.filter(({ path }) => path === AVATAR_PATH)).toHaveLength(1);
  });

  test('names the missing access when user-service refuses a change', async ({
    page,
    userService,
  }) => {
    userService.answer('UpdateUser', ACCESS_DENIED);
    await openSettings(page);
    const fullName = buildFullName();

    await saveEditedName(page, fullName);

    await expectErrorOutcome(page, t('settings.toasts.forbidden'));
    await expect(nameField(page)).toHaveValue(fullName);
  });

  test('ends the local session even when user-service refuses the sign-out', async ({
    page,
    gateway,
    userService,
  }) => {
    userService.answer(SIGN_OUT_PATH, REST_ACCESS_DENIED);
    await signIn(page);
    await sidebarSignOutOf(page).click();

    await expectSignInPage(page);
    expect(gateway.requests.at(-1)?.path).toBe(SIGN_OUT_PATH);
    await page.goto('/settings');
    await expectSignInPage(page);
  });

  test.describe('for an account without a role', () => {
    test.use({ accountHasRole: false });

    test('changes the profile and the photo, and signs out', async ({
      page,
      gateway,
      userService,
      photoHost,
    }) => {
      const avatarUrl = `${photoHost.origin}/avatars/${buildAvatarKey()}`;
      userService.answer(AVATAR_PATH, { status: 200, body: { avatarUrl } });
      const fullName = buildFullName();
      const photos = page.locator(`img[src="${avatarUrl}"]`);
      await openSettings(page);

      await saveEditedName(page, fullName);
      await expectSuccessOutcome(page, t('settings.toasts.saved'));
      await expect(nameField(page)).toHaveValue(fullName);
      await choosePhoto(page);
      await expectSuccessOutcome(page, avatarText.uploaded);
      // In the page and in the header. A photo that the CSP blocks falls back to the initials.
      await expect(photos).toHaveCount(2);
      await expect.poll(() => loadedWidthOf(photos.first())).toBeGreaterThan(0);

      await avatarButton(page).click();
      await avatarMenuItem(page, avatarText.remove).click();
      await expectSuccessOutcome(page, avatarText.removed);
      await expect(photos).toHaveCount(0);

      await sidebarSignOutOf(page).click();
      await expectSignInPage(page);
      expect(gateway.requests.map(({ operation, path }) => operation ?? path)).toEqual(
        expect.arrayContaining(['UpdateUser', AVATAR_PATH, 'RemoveAvatarUser', SIGN_OUT_PATH])
      );
    });

    test('names the missing access when the gateway refuses a social link', async ({
      page,
      gateway,
    }) => {
      await openSettings(page);

      await linkButton(page, GOOGLE.provider).click();

      await expectErrorOutcome(page, t('settings.social.failures.forbidden', GOOGLE));
      expect(gateway.requests.filter(({ path }) => path === LINK_PATH)).toHaveLength(1);
    });
  });

  test('explains a 429, repeats nothing itself and signs in later', async ({ page, gateway }) => {
    gateway.refuseNext('SignInUser', 'rate_limited');
    await fillSignIn(page);
    await submitSignIn(page);
    await expectSignInErrorCardWithoutRetry(page, signInErrorMessages.rateLimited);

    expect(operationsOf(gateway)).toEqual(['SignInUser']);

    await backButtonOf(page).click();
    await submitSignIn(page);

    await expectSignInSuccessCard(page);
    expect(operationsOf(gateway)).toEqual(['SignInUser', 'SignInUser']);
  });

  test('explains a 503 of an overloaded service and signs in on the retry', async ({
    page,
    gateway,
  }) => {
    gateway.refuseNext('SignInUser', 'upstream_overloaded');
    await fillSignIn(page);
    await submitSignIn(page);
    await expectSignInErrorCard(page, signInErrorMessages.transient);

    await retryButtonOf(page).click();

    await expectSignInSuccessCard(page);
    expect(operationsOf(gateway)).toEqual(['SignInUser', 'SignInUser']);
  });
});
