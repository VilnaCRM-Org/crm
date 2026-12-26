import test from '@tests/e2e/utils/read-only-test';

import { PAGES, screenSizes } from './constants';
import takeVisualSnapshot from './take-visual-snapshot';

const onDeployedSites = { tag: ['@deployed', '@prod-safe'] };

test.describe.parallel('Sign-in Visual Tests', () => {
  for (const screen of screenSizes) {
    test(`[sign-in] ${screen.name}`, onDeployedSites, async ({ page }) => {
      await takeVisualSnapshot(page, PAGES.SIGN_IN, screen);
    });
  }
});
