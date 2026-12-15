import type { Page } from '@playwright/test';

import { chipOf } from '@tests/e2e/utils/app-shell';
import { test, expect } from '@tests/e2e/utils/fixtures';
import {
  PROFILE_NODE,
  holdReply,
  replyWithAvatarRemoved,
  replyWithProfile,
  signInToSettings,
  stubChipProfile,
  stubProfile,
  watchContactedOrigins,
  type StubbedProfile,
} from '@tests/e2e/utils/profile-stub';
import {
  expectErrorOutcome,
  expectNoPersonalDataInUrls,
  expectOnlyAllowedOrigins,
  expectSuccessOutcome,
  openLoadedSettingsDirectly,
} from '@tests/e2e/utils/settings-page';

import {
  MOCK_PHOTO,
  avatarButton,
  avatarFileInput,
  avatarMenuItem,
  avatarText,
  avatarUrlOn,
  photosOf,
  replyWithMissingPhoto,
  replyWithUploadProblem,
  replyWithUploaded,
  stubAvatar,
} from './utils/avatar-stub';

const TWO_MIB = 2 * 1024 * 1024;

const photoFile = (
  overrides: { readonly name?: string; readonly mimeType?: string; readonly buffer?: Buffer } = {}
): { name: string; mimeType: string; buffer: Buffer } => ({
  name: overrides.name ?? 'portrait.webp',
  mimeType: overrides.mimeType ?? 'image/webp',
  buffer: overrides.buffer ?? MOCK_PHOTO,
});

const documentOrigin = (page: Page): string => new URL(page.url()).origin;

const restOrigin = (page: Page): string =>
  new URL(process.env.REACT_APP_MOCKOON_URL ?? page.url()).origin;

async function chooseThroughMenu(page: Page, file: ReturnType<typeof photoFile>): Promise<void> {
  await avatarButton(page).click();
  const chooser = page.waitForEvent('filechooser');
  await avatarMenuItem(page, avatarText.upload).click();
  await (await chooser).setFiles(file);
}

test.describe('Settings profile photo (PR #416, S8)', () => {
  let contacted: () => string[] = () => [];
  let stub: StubbedProfile;

  test.beforeEach(async ({ page }) => {
    contacted = watchContactedOrigins(page);
    await signInToSettings(page);
  });

  test.afterEach(({ page }) => {
    expectOnlyAllowedOrigins(contacted(), page.url(), stub.calls, [restOrigin(page)]);
    expectNoPersonalDataInUrls(contacted(), [PROFILE_NODE.email]);
  });

  test('uploads a chosen photo as multipart and shows it in the header and the chip', async ({
    page,
  }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);
    await expect(photosOf(page)).toHaveCount(0);
    const avatarUrl = avatarUrlOn(documentOrigin(page));
    const avatar = await stubAvatar(page, { upload: replyWithUploaded(avatarUrl) });

    await chooseThroughMenu(page, photoFile());

    await expectSuccessOutcome(page, avatarText.uploaded);
    expect(avatar.uploads).toHaveLength(1);
    expect(avatar.uploads[0]?.url).toContain(
      `/api/users/${PROFILE_NODE.id.split('/').at(-1) ?? ''}/avatar`
    );
    expect(avatar.uploads[0]?.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(avatar.uploads[0]?.authorization).toMatch(/^Bearer \S+$/);
    await expect(photosOf(page)).toHaveCount(2);
    await expect(photosOf(page).first()).toHaveAttribute('src', avatarUrl);
    await expect(chipOf(page).locator('img')).toHaveAttribute('src', avatarUrl);
    await expect(avatarButton(page)).toBeFocused();
  });

  test('accepts a photo set straight on the labelled file input', async ({ page }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);
    const avatarUrl = avatarUrlOn(documentOrigin(page));
    const avatar = await stubAvatar(page, { upload: replyWithUploaded(avatarUrl) });

    await avatarFileInput(page).setInputFiles(photoFile({ name: 'p.png', mimeType: 'image/png' }));

    await expectSuccessOutcome(page, avatarText.uploaded);
    expect(avatar.uploads).toHaveLength(1);
  });

  test('announces the upload while it runs and blocks a second change', async ({ page }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);
    const held = holdReply(replyWithUploaded(avatarUrlOn(documentOrigin(page))));
    const avatar = await stubAvatar(page, { upload: held.reply });

    await chooseThroughMenu(page, photoFile());

    await expect(page.getByRole('status').filter({ hasText: avatarText.uploading })).toHaveCount(1);
    await expect(avatarButton(page)).toHaveAttribute('aria-disabled', 'true');
    await avatarButton(page).click({ force: true });
    await expect(page.getByRole('menu')).toHaveCount(0);
    held.release();
    await expectSuccessOutcome(page, avatarText.uploaded);
    expect(avatar.uploads).toHaveLength(1);
  });

  test('refuses a file of another type before sending anything', async ({ page }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);
    const avatar = await stubAvatar(page);

    await avatarFileInput(page).setInputFiles(
      photoFile({ name: 'notes.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
    );

    await expectErrorOutcome(page, avatarText.wrongType);
    expect(avatar.uploads).toHaveLength(0);
  });

  test('refuses a file over 2 MiB before sending anything', async ({ page }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);
    const avatar = await stubAvatar(page);

    await avatarFileInput(page).setInputFiles(photoFile({ buffer: Buffer.alloc(TWO_MIB + 1) }));

    await expectErrorOutcome(page, avatarText.tooLarge);
    expect(avatar.uploads).toHaveLength(0);
  });

  for (const [status, message] of [
    [422, avatarText.invalid],
    [413, avatarText.tooLarge],
    [429, avatarText.rateLimited],
    [503, avatarText.unavailable],
    [500, avatarText.transient],
  ] as const) {
    test(`announces a ${status} answer with its own message and keeps the monogram`, async ({
      page,
    }) => {
      stub = await stubProfile(page);
      await openLoadedSettingsDirectly(page);
      const avatar = await stubAvatar(page, { upload: replyWithUploadProblem(status) });

      await avatarFileInput(page).setInputFiles(photoFile());

      await expectErrorOutcome(page, message);
      expect(avatar.uploads).toHaveLength(1);
      await expect(photosOf(page)).toHaveCount(0);
    });
  }

  test('removes the photo through GraphQL and falls back to the monogram', async ({
    page,
    baseURL,
  }) => {
    const avatarUrl = avatarUrlOn(new URL(baseURL ?? 'http://localhost').origin);
    stubChipProfile(page, { avatarUrl });
    stub = await stubProfile(page, {
      CurrentUser: [replyWithProfile({ avatarUrl })],
      RemoveAvatarUser: [replyWithAvatarRemoved()],
    });
    await stubAvatar(page);
    await openLoadedSettingsDirectly(page);
    await expect(photosOf(page)).toHaveCount(2);

    await avatarButton(page).click();
    await avatarMenuItem(page, avatarText.remove).click();

    await expectSuccessOutcome(page, avatarText.removed);
    expect(stub.count('RemoveAvatarUser')).toBe(1);
    expect(stub.calls.find((call) => call.operation === 'RemoveAvatarUser')?.variables).toEqual({
      input: { id: PROFILE_NODE.id, clientMutationId: expect.any(String) },
    });
    await expect(photosOf(page)).toHaveCount(0);
    await expect(avatarButton(page)).toBeFocused();
  });

  test('offers no removal when there is no photo', async ({ page }) => {
    stub = await stubProfile(page);
    await openLoadedSettingsDirectly(page);

    await avatarButton(page).click();

    await expect(avatarMenuItem(page, avatarText.upload)).toBeVisible();
    await expect(avatarMenuItem(page, avatarText.remove)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(avatarButton(page)).toBeFocused();
  });

  test('shows the monogram when the stored photo fails to load', async ({ page, baseURL }) => {
    const avatarUrl = avatarUrlOn(new URL(baseURL ?? 'http://localhost').origin);
    stubChipProfile(page, { avatarUrl });
    stub = await stubProfile(page, { CurrentUser: [replyWithProfile({ avatarUrl })] });
    const avatar = await stubAvatar(page, { photo: replyWithMissingPhoto });

    await openLoadedSettingsDirectly(page);

    await expect.poll(() => avatar.photos.length).toBeGreaterThan(0);
    await expect(photosOf(page)).toHaveCount(0);
    await expect(avatarButton(page)).toBeVisible();
  });
});
