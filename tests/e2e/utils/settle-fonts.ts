import type { Page } from '@playwright/test';

/**
 * Loads every font of the document. A navigation aborts a font that is still on its way. Firefox
 * reports that as a console error, which fails the runtime-error gate. `document.fonts.ready` does
 * not prevent it: it is already resolved while a face that only the next layout needs has not yet
 * started. A font that cannot be loaded does not reject here: the browser reports it to the gate.
 */
export default async function settleFonts(page: Page): Promise<void> {
  await page.waitForFunction(async () => {
    await Promise.allSettled([...document.fonts].map((face) => face.load()));
    return true;
  });
}
