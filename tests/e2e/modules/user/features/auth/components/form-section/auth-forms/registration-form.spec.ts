import { type Locator, type Page } from '@playwright/test';

import { test, expect } from '@tests/e2e/utils/fixtures';

import fillInput from '../../../../../../../utils/fill-input';
import { t } from '../../../../../../../utils/initialize-localization';

import {
  REGISTRATION_URL,
  REGISTRATION_API_URL,
  successNotificationTitle,
  userData,
} from './constants/constants';
import { fillEmailInput, fillInitialsInput, fillPasswordInput } from './utils/fill-form';
import getFormFields from './utils/get-form-fields';
import { emailTakenResponse, serverErrorResponse, successResponse } from './utils/responses';

const emailUsedText: string = t('sign_up.errors.email_used');
const genericErrorText: string = t('sign_up.errors.signup_error');
const successDescription: string = t('notifications.success.description');
const errorTitle: string = t('notifications.error.title');
const confettiImageName: string = t('notifications.success.images.confetti');
const gearsImageName: string = t('notifications.success.images.gears');

const errorHeadingOf = (page: Page): Locator =>
  page.getByRole('heading', { level: 2, name: errorTitle, exact: true });

test.describe('Registration Form', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(REGISTRATION_URL);
  });

  test('submits successfully with valid data', async ({ page }) => {
    const { initialsInput, emailInput, passwordInput, signupButton } = getFormFields(page);

    await fillInput(initialsInput, userData.fullName);
    await fillInput(emailInput, userData.email);
    await fillInput(passwordInput, userData.password);

    let release: () => void = () => {};
    const inFlight = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(REGISTRATION_API_URL, async (route) => {
      await inFlight;
      return successResponse(route);
    });

    await signupButton.click();
    await expect(signupButton).toBeDisabled();
    release();

    await expect(
      page.getByRole('heading', { level: 2, name: successNotificationTitle })
    ).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: successDescription })).toHaveText(
      successDescription
    );
    await expect(page.getByRole('img', { name: confettiImageName })).toHaveCount(0);
    await expect(page.getByRole('img', { name: gearsImageName })).toHaveCount(0);
  });

  test('should display error messages for invalid inputs', async ({ page }) => {
    await fillInitialsInput(page, userData);
    await fillEmailInput(page, userData);
    await fillPasswordInput(page, userData);

    await expect(page).toHaveURL(REGISTRATION_URL);
    await expect(page.locator(`text=${successNotificationTitle}`)).toBeHidden();
  });

  test('displays server error on registration failure', async ({ page }) => {
    const { initialsInput, emailInput, passwordInput, signupButton } = getFormFields(page);

    let release: () => void = () => {};
    const inFlight = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(REGISTRATION_API_URL, async (route) => {
      await inFlight;
      return serverErrorResponse(400, { message: 'EMAIL_ALREADY_EXISTS' })(route);
    });

    await fillInput(initialsInput, userData.fullName);
    await fillInput(emailInput, userData.email);
    await fillInput(passwordInput, userData.password);
    await signupButton.click();
    await expect(signupButton).toBeDisabled();
    release();

    await expect(errorHeadingOf(page)).toBeVisible();
    await expect(page.locator('[role="alert"]')).toBeVisible();
  });
});

async function fillValidRegistration(page: Page): Promise<Locator> {
  const { initialsInput, emailInput, passwordInput, signupButton } = getFormFields(page);
  await fillInput(initialsInput, userData.fullName);
  await fillInput(emailInput, userData.email);
  await fillInput(passwordInput, userData.password);
  return signupButton;
}

test.describe('Registration Form error text', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(REGISTRATION_URL);
  });

  test('names the used e-mail when user-service reports the address as registered', async ({
    page,
  }) => {
    await page.route(REGISTRATION_API_URL, emailTakenResponse);

    const signupButton = await fillValidRegistration(page);
    await signupButton.click();

    await expect(errorHeadingOf(page)).toBeFocused();
    await expect(page.getByRole('alert')).toHaveText(emailUsedText);
  });

  test('keeps the generic error text for a conflict that names no field', async ({ page }) => {
    await page.route(
      REGISTRATION_API_URL,
      serverErrorResponse(409, { errors: [{ message: 'User already exists' }] })
    );

    const signupButton = await fillValidRegistration(page);
    await signupButton.click();

    await expect(errorHeadingOf(page)).toBeFocused();
    await expect(page.getByRole('alert')).toHaveText(genericErrorText);
  });
});

test.describe('Registration Form loader behaviour', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(REGISTRATION_URL);
  });

  test('shows the in-button busy state and aria-busy while the request is in flight', async ({
    page,
  }) => {
    let release: () => void = () => {};
    const inFlight = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(REGISTRATION_API_URL, async (route) => {
      await inFlight;
      return successResponse(route);
    });

    const signupButton = await fillValidRegistration(page);
    await signupButton.click();

    await expect(signupButton).toBeDisabled();
    await expect(signupButton).toHaveClass(/MuiButton-loading/);
    await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true');

    release();
  });

  test('does not submit a second time while the button is loading', async ({ page }) => {
    let postCount = 0;
    let release: () => void = () => {};
    const inFlight = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(REGISTRATION_API_URL, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      postCount += 1;
      await inFlight;
      return successResponse(route);
    });

    const signupButton = await fillValidRegistration(page);
    await signupButton.click();
    await expect(signupButton).toBeDisabled();
    await expect.poll(() => postCount).toBe(1);
    await signupButton.click({ force: true });

    expect(postCount).toBe(1);
    release();
  });

  test('moves focus to the error heading itself after a registration failure', async ({ page }) => {
    await page.route(
      REGISTRATION_API_URL,
      serverErrorResponse(400, { message: 'EMAIL_ALREADY_EXISTS' })
    );

    const signupButton = await fillValidRegistration(page);
    await signupButton.click();

    await expect(page.locator('[role="alert"]')).toBeVisible();
    await expect(errorHeadingOf(page)).toBeFocused();
    await expect(errorHeadingOf(page)).toHaveAttribute('tabindex', '-1');
  });
});
