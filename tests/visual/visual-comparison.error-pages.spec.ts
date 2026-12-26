import test from '@tests/e2e/utils/read-only-test';

import { forbiddenScreens, PAGES, serverErrorScreens } from './constants';
import takeVisualSnapshot from './take-visual-snapshot';

const errorPageShots = [
  ...forbiddenScreens.map((screen) => ({ url: PAGES.FORBIDDEN, screen })),
  ...serverErrorScreens.map((screen) => ({ url: PAGES.SERVER_ERROR, screen })),
];

const onDeployedSites = { tag: ['@deployed', '@prod-safe'] };

test.describe.parallel('Error-page Visual Tests', () => {
  for (const { url, screen } of errorPageShots) {
    test(`[error-pages] ${screen.name}`, onDeployedSites, async ({ page }) => {
      await takeVisualSnapshot(page, url, screen);
    });
  }
});
