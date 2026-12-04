import { expect, test, type Locator, type Page } from '@playwright/test';

import {
  avatarButton,
  avatarMenuItem,
  avatarText,
  avatarUrlOn,
  photosOf,
  stubAvatar,
} from '@tests/e2e/modules/user/features/settings/utils/avatar-stub';
import {
  holdReply,
  replyWithViolations,
  TAKEN_EMAIL_VIOLATION,
  replyWithProfile,
  replyWithSaved,
  replyWithStatus,
  stubProfile,
  PROFILE_NODE,
  type ProfileReplies,
} from '@tests/e2e/modules/user/features/settings/utils/profile-stub';
import {
  currentPasswordField,
  type DocumentBox,
  emailField,
  expectErrorOutcome,
  nameField,
  newPasswordField,
  outcomeIn,
  saveButton,
  saveEmailButton,
  saveNameButton,
  setPasswordButton,
  text,
} from '@tests/e2e/modules/user/features/settings/utils/settings-page';
import { freezeClock } from '@tests/e2e/utils/freeze-clock';
import { t } from '@tests/e2e/utils/initialize-localization';
import recordNoticeAnimations from '@tests/e2e/utils/record-notice-animations';
import { seedPreloadedAuthToken } from '@tests/utils/seed-preloaded-auth-token';

import { currentLanguage, notFoundScreens, PAGES, type ScreenSize, screenSizes } from './constants';
import stabilizePage, { type StabilizeOptions, waitForShellBell } from './stabilize-page';
import takeStableSnapshot, { SNAPSHOT_OPTIONS } from './take-stable-snapshot';

const PASSWORD = 'Current1pass';
const NEW_PASSWORD = 'Another2pass';
const NEW_NAME = 'Іван Коваль';
const NEW_EMAIL = 'ivan.koval@example.com';

const SUCCESS_MESSAGES: readonly string[] = [text.saved, text.emailSent, text.passwordChanged];
const SUCCESS_UNREAD = 4;
const TRANSIENT_UNREAD = 2;

const FROZEN_AT = Date.parse('2026-11-11T10:00:00Z');
const FIGMA_FRAME = { width: 1440, height: 900 };
const FIGMA_EDGES = [1087, 8, 1366, 125] as const;
const EXTENT_TOLERANCE_PX = 2;

const personalHeading: string = t('settings.profile.sections.personal');
const loadFailed: string = t('settings.profile.load_failed');

const SUCCESS_CAPTURE = 'bell-success';
const TRANSIENT_CAPTURE = 'bell-transient';

async function openSettings(
  page: Page,
  screen: ScreenSize,
  replies: ProfileReplies,
  options: StabilizeOptions = {}
): Promise<void> {
  await page.setViewportSize({ width: screen.width, height: screen.height });
  await seedPreloadedAuthToken(page);
  await stubProfile(page, replies);
  await stabilizePage(page, PAGES.SETTINGS, options);
}

async function openClockedSettings(
  page: Page,
  screen: ScreenSize,
  replies: ProfileReplies,
  options: StabilizeOptions = {}
): Promise<void> {
  await page.clock.install({ time: FROZEN_AT });
  await openSettings(page, screen, replies, options);
}

const mergedShapeOf = (page: Page): Locator =>
  page
    .getByRole('banner')
    .getByRole('button', { name: text.noticeClose, exact: true })
    .first()
    .locator('xpath=ancestor::ul[1]/../../..');

const outerBoxOf = (shape: Locator): Promise<DocumentBox> =>
  shape.evaluate((root): DocumentBox => {
    const rects = [...root.children].map((child) => child.getBoundingClientRect());
    const left = Math.min(...rects.map((rect) => rect.left));
    const top = Math.min(...rects.map((rect) => rect.top));
    return {
      x: left,
      y: top,
      width: Math.max(...rects.map((rect) => rect.right)) - left,
      height: Math.max(...rects.map((rect) => rect.bottom)) - top,
    };
  });

async function expectFigmaExtent(page: Page): Promise<void> {
  const furthestEdge = async (): Promise<number> => {
    const box = await outerBoxOf(mergedShapeOf(page));
    const edges = [box.x, box.y, box.x + box.width, box.y + box.height];
    return Math.max(
      ...edges.map((edge, index) => Math.abs(edge - (FIGMA_EDGES[index] ?? Infinity)))
    );
  };
  await expect.poll(furthestEdge).toBeLessThanOrEqual(EXTENT_TOLERANCE_PX);
}

const DESKTOP_SCREENS: readonly ScreenSize[] = notFoundScreens.filter(
  (screen) => screen.name === 'desktop'
);

async function expectResting(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 2, name: personalHeading })).toBeVisible();
  await expect(nameField(page)).toHaveValue(PROFILE_NODE.initials);
}

const settingsSnapshotName = (screen: ScreenSize, name: string): string =>
  `${currentLanguage}_settings-${name}_${screen.name}.png`;

const takeSettingsSnapshot = (page: Page, screen: ScreenSize, name: string): Promise<void> =>
  takeStableSnapshot(page, settingsSnapshotName(screen, name));

async function openWithPhoto(page: Page, screen: ScreenSize, baseURL?: string): Promise<void> {
  await stubAvatar(page);
  const avatarUrl = avatarUrlOn(new URL(PAGES.SETTINGS, baseURL).origin);
  await openSettings(page, screen, { CurrentUser: [replyWithProfile({ avatarUrl })] });
  await expectResting(page);
  await expect(photosOf(page).filter({ visible: true }).first()).toBeVisible();
  await expect
    .poll(() =>
      photosOf(page).evaluateAll((images) =>
        images.every((image) => image instanceof HTMLImageElement && image.naturalWidth > 0)
      )
    )
    .toBe(true);
}

async function scrollToTop(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
}

async function fillEveryAspect(page: Page): Promise<void> {
  await nameField(page).fill(NEW_NAME);
  await emailField(page).fill(NEW_EMAIL);
  await currentPasswordField(page).fill(PASSWORD);
  await newPasswordField(page).fill(NEW_PASSWORD);
}

const everyAspectReplies = (): ProfileReplies => {
  const saved = replyWithSaved({
    initials: NEW_NAME,
    confirmed: false,
    pendingEmail: NEW_EMAIL,
  });
  return { UpdateUser: [replyWithSaved({ initials: NEW_NAME }), saved, saved] };
};

async function saveEveryAspect(page: Page): Promise<void> {
  await fillEveryAspect(page);
  await freezeClock(page);
  await saveNameButton(page).click();
  await expect(saveNameButton(page)).toBeHidden();
  await saveEmailButton(page).click();
  await expect(saveEmailButton(page)).toBeHidden();
  await saveButton(page).click();
}

async function expectEverySuccess(page: Page): Promise<void> {
  for (const message of SUCCESS_MESSAGES) {
    await expect(outcomeIn(page, message)).toBeVisible();
  }
}

test.describe.parallel('Settings visual tests (issue #330)', () => {
  test.use({ timezoneId: 'UTC' });

  for (const screen of screenSizes) {
    test(`[settings] resting ${screen.name}`, async ({ page }) => {
      await openSettings(page, screen, {});
      await expectResting(page);

      await takeSettingsSnapshot(page, screen, 'resting');
    });
  }

  for (const screen of notFoundScreens) {
    test(`[settings] unconfirmed e-mail row ${screen.name}`, async ({ page }) => {
      await openSettings(page, screen, { CurrentUser: [replyWithProfile({ confirmed: false })] });
      await expectResting(page);
      await expect(page.getByText(text.unconfirmed, { exact: true })).toBeVisible();

      await takeSettingsSnapshot(page, screen, 'unconfirmed');
    });

    test(`[settings] stored photo ${screen.name}`, async ({ page, baseURL }) => {
      await openWithPhoto(page, screen, baseURL);

      await takeSettingsSnapshot(page, screen, 'photo');
    });

    test(`[settings] photo menu open ${screen.name}`, async ({ page, baseURL }) => {
      await openWithPhoto(page, screen, baseURL);
      await avatarButton(page).click();
      await expect(avatarMenuItem(page, avatarText.remove)).toBeVisible();

      await takeSettingsSnapshot(page, screen, 'photo-menu');
    });

    test(`[settings] first password ${screen.name}`, async ({ page }) => {
      await openSettings(page, screen, {
        CurrentUser: [replyWithProfile({ hasPassword: false })],
      });
      await expectResting(page);
      await expect(currentPasswordField(page)).toHaveCount(0);
      await expect(setPasswordButton(page)).toBeVisible();

      await takeSettingsSnapshot(page, screen, 'first-password');
    });

    test(`[settings] field errors ${screen.name}`, async ({ page }) => {
      await openSettings(page, screen, {
        UpdateUser: [
          replyWithViolations({ path: 'initials', message: 'Bad name' }),
          replyWithViolations(TAKEN_EMAIL_VIOLATION),
          replyWithViolations({ path: 'newPassword', message: 'Too weak' }),
        ],
      });
      await expectResting(page);
      await fillEveryAspect(page);
      await saveNameButton(page).click();
      await expect(nameField(page)).toHaveAttribute('aria-invalid', 'true');
      await saveEmailButton(page).click();
      await expect(page.getByText(text.emailTaken, { exact: true })).toBeVisible();
      await saveButton(page).click();
      await expect(newPasswordField(page)).toHaveAttribute('aria-invalid', 'true');

      await takeSettingsSnapshot(page, screen, 'field-errors');
    });

    test(`[settings] skeleton ${screen.name}`, async ({ page }) => {
      const gate = holdReply(replyWithProfile());
      await openSettings(page, screen, { CurrentUser: [gate.reply] });
      await expect(page.locator('#profile-skeleton-save')).toBeVisible();

      await takeSettingsSnapshot(page, screen, 'skeleton');
    });

    test(`[settings] load failure ${screen.name}`, async ({ page }) => {
      await openSettings(page, screen, { CurrentUser: [replyWithStatus(503)] });
      await expect(page.getByRole('alert').filter({ hasText: loadFailed })).toBeAttached();
      await expect(page.getByRole('button', { name: text.tryAgain, exact: true })).toBeVisible();

      await takeSettingsSnapshot(page, screen, 'load-failure');
    });
  }

  for (const screen of notFoundScreens) {
    test(`[settings] success outcomes ${screen.name}`, async ({ page }) => {
      await openClockedSettings(page, screen, everyAspectReplies());
      await expectResting(page);
      await saveEveryAspect(page);
      await expectEverySuccess(page);
      await waitForShellBell(page, SUCCESS_UNREAD);

      await scrollToTop(page);
      await takeSettingsSnapshot(page, screen, SUCCESS_CAPTURE);
    });

    test(`[settings] transient error ${screen.name}`, async ({ page }) => {
      await openClockedSettings(page, screen, { UpdateUser: [replyWithStatus(503)] });
      await expectResting(page);
      await nameField(page).fill(NEW_NAME);
      await freezeClock(page);
      await saveNameButton(page).click();
      await expectErrorOutcome(page, text.transient);

      await scrollToTop(page);
      await waitForShellBell(page, TRANSIENT_UNREAD);
      await takeSettingsSnapshot(page, screen, TRANSIENT_CAPTURE);
    });
  }

  for (const screen of DESKTOP_SCREENS) {
    test(`[settings] one success fills the drawn extent ${screen.name}`, async ({ page }) => {
      await openClockedSettings(
        page,
        { ...screen, ...FIGMA_FRAME },
        { UpdateUser: [replyWithSaved({ initials: NEW_NAME })] }
      );
      await expectResting(page);
      await nameField(page).fill(NEW_NAME);
      await freezeClock(page);
      await saveNameButton(page).click();
      await expect(outcomeIn(page, text.saved)).toBeVisible();
      await scrollToTop(page);

      await expectFigmaExtent(page);
    });
  }

  for (const screen of DESKTOP_SCREENS) {
    test(`[settings] success outcomes under reduced motion ${screen.name}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openClockedSettings(page, screen, everyAspectReplies(), { motion: 'allowed' });
      await expectResting(page);
      const startedAnimations = await recordNoticeAnimations(page);
      await saveEveryAspect(page);
      await expectEverySuccess(page);

      expect(await startedAnimations()).toBe(0);
      await waitForShellBell(page, SUCCESS_UNREAD);
      await scrollToTop(page);
      await expect(page).toHaveScreenshot(settingsSnapshotName(screen, SUCCESS_CAPTURE), {
        ...SNAPSHOT_OPTIONS,
        animations: 'allow',
      });
    });
  }
});
