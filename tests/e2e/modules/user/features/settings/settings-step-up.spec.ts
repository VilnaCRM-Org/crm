import { buildEmail, buildPassword } from '@tests/builders';
import fillInput from '@tests/e2e/utils/fill-input';
import { test, expect } from '@tests/e2e/utils/fixtures';
import {
  replyWithCodedError,
  replyWithPasswordSet,
  replyWithProfile,
  signInToSettings,
  stubProfile,
} from '@tests/e2e/utils/profile-stub';
import {
  currentPasswordField,
  newPasswordField,
  openLoadedSettingsDirectly,
  outcomeIn,
  saveButton,
  saveEditedEmail,
  setPasswordButton,
  text,
} from '@tests/e2e/utils/settings-page';

const newEmail = buildEmail();
const newPassword = buildPassword();

test.describe('Settings step-up (user-service v2.9.2)', () => {
  test.beforeEach(async ({ page }) => {
    await signInToSettings(page);
  });

  test('a stale sign-in asks to sign in again and the action ends the session', async ({
    page,
  }) => {
    const stub = await stubProfile(page, {
      UpdateUser: [
        replyWithCodedError('Reauthentication required.', 403, 'REAUTHENTICATION_REQUIRED'),
      ],
    });
    await openLoadedSettingsDirectly(page);

    await saveEditedEmail(page, newEmail);

    await expect(outcomeIn(page, text.reauthRequired)).toBeVisible();
    expect(stub.count('UpdateUser')).toBe(1);
    await page.getByRole('button', { name: text.signInAgain, exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test('a social account sets its first password without a current one', async ({ page }) => {
    const stub = await stubProfile(page, {
      CurrentUser: [replyWithProfile({ hasPassword: false })],
      SetPasswordUser: [replyWithPasswordSet()],
    });
    await openLoadedSettingsDirectly(page);
    await expect(currentPasswordField(page)).toHaveCount(0);

    await fillInput(newPasswordField(page), newPassword);
    await setPasswordButton(page).click();

    await expect(outcomeIn(page, text.passwordSet)).toBeVisible();
    await expect(currentPasswordField(page)).toHaveValue('');
    await expect(saveButton(page)).toBeVisible();
    expect(stub.count('UpdateUser')).toBe(0);
    expect(stub.calls.find((call) => call.operation === 'SetPasswordUser')?.variables).toEqual({
      input: { id: expect.any(String), newPassword, clientMutationId: expect.any(String) },
    });
  });

  test('an account that already has a password switches to the change form', async ({ page }) => {
    await stubProfile(page, {
      CurrentUser: [replyWithProfile({ hasPassword: false })],
      SetPasswordUser: [
        replyWithCodedError('Password is already set.', 409, 'PASSWORD_ALREADY_SET'),
      ],
    });
    await openLoadedSettingsDirectly(page);

    await fillInput(newPasswordField(page), newPassword);
    await setPasswordButton(page).click();

    await expect(outcomeIn(page, text.passwordAlreadySet)).toBeVisible();
    await expect(currentPasswordField(page)).toBeVisible();
  });
});
