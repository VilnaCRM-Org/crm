import fs from 'node:fs';
import path from 'node:path';

import type { Locator, Page, Route } from '@playwright/test';

import { buildAvatarKey } from '@tests/builders';
import { t } from '@tests/e2e/utils/initialize-localization';
import type { Reply } from '@tests/e2e/utils/profile-stub';

const UPLOAD_URL = '**/api/users/*/avatar';
const PHOTO_URL = '**/api/avatars/*.webp';

export const MOCK_PHOTO = fs.readFileSync(
  path.resolve(__dirname, '../../../../../../../docker/mockoon/avatar.webp')
);

export interface RecordedUpload {
  readonly url: string;
  readonly contentType: string | undefined;
  readonly authorization: string | undefined;
  readonly bytes: number;
}

export interface StubbedAvatar {
  readonly uploads: RecordedUpload[];
  readonly photos: string[];
}

export interface AvatarReplies {
  readonly upload?: Reply;
  readonly photo?: Reply;
}

export const avatarUrlOn = (origin: string): string => `${origin}/api/avatars/${buildAvatarKey()}`;

export const replyWithUploaded =
  (avatarUrl: string): Reply =>
  (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ avatarUrl }),
    });

export const replyWithUploadProblem =
  (status: number): Reply =>
  (route) =>
    route.fulfill({
      status,
      contentType: 'application/problem+json',
      body: JSON.stringify({ title: 'An error occurred', status }),
    });

export const replyWithPhoto: Reply = (route: Route) =>
  route.fulfill({ status: 200, contentType: 'image/webp', body: MOCK_PHOTO });

export const replyWithMissingPhoto: Reply = (route: Route) =>
  route.fulfill({ status: 404, contentType: 'application/problem+json', body: '{}' });

export async function stubAvatar(page: Page, replies: AvatarReplies = {}): Promise<StubbedAvatar> {
  const uploads: RecordedUpload[] = [];
  const photos: string[] = [];

  await page.route(UPLOAD_URL, async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fallback();
    uploads.push({
      url: request.url(),
      contentType: request.headers()['content-type'],
      authorization: request.headers().authorization,
      bytes: request.postDataBuffer()?.length ?? 0,
    });
    return (replies.upload ?? replyWithUploadProblem(500))(route);
  });
  await page.route(PHOTO_URL, async (route) => {
    photos.push(route.request().url());
    return (replies.photo ?? replyWithPhoto)(route);
  });
  return { uploads, photos };
}

export const avatarText = {
  change: t('settings.avatar.change'),
  upload: t('settings.avatar.upload'),
  remove: t('settings.avatar.remove'),
  fileLabel: t('settings.avatar.file_label'),
  uploading: t('settings.avatar.busy.upload'),
  uploaded: t('settings.avatar.uploaded'),
  removed: t('settings.avatar.removed'),
  wrongType: t('settings.avatar.failures.wrong_type'),
  tooLarge: t('settings.avatar.failures.too_large'),
  invalid: t('settings.avatar.failures.invalid'),
  rateLimited: t('settings.avatar.failures.rate_limited'),
  unavailable: t('settings.avatar.failures.unavailable'),
  transient: t('settings.avatar.failures.transient'),
};

export const avatarButton = (page: Page): Locator =>
  page.getByRole('button', { name: avatarText.change, exact: true });

export const avatarMenuItem = (page: Page, name: string): Locator =>
  page.getByRole('menuitem', { name, exact: true });

export const avatarFileInput = (page: Page): Locator =>
  page.getByLabel(avatarText.fileLabel, { exact: true });

export const photosOf = (page: Page): Locator => page.locator('img[alt=""][src*="/api/avatars/"]');
