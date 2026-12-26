import type { Page } from '@playwright/test';

import { seedPreloadedAuthToken } from '@tests/utils/seed-preloaded-auth-token';

/**
 * Every load of this page starts without a session. The image of the pull request lanes signs each
 * visitor in with a token of its build, and a blank window token wins over that one. A published
 * image reads neither, so this changes nothing on a deployed site.
 */
export default async function startSignedOut(page: Page): Promise<void> {
  await seedPreloadedAuthToken(page, '');
}
