import type { Page } from '@playwright/test';

/**
 * Waits until no finite transition or animation runs any more. A button that becomes enabled fades
 * from its disabled grey for 250 ms, and axe would measure the contrast of a colour in between. An
 * endless animation, such as a loader, has no end to wait for and is left alone.
 */
export default async function settleTransitions(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const running = (): Animation[] =>
      document
        .getAnimations()
        .filter(
          ({ effect, playState }) =>
            playState === 'running' && Number.isFinite(effect?.getComputedTiming().endTime)
        );

    for (let active = running(); active.length > 0; active = running()) {
      // A transition that another one replaces rejects its promise; the next round sees it.
      await Promise.allSettled(active.map(({ finished }) => finished));
    }
  });
}
