import { test as base } from '@playwright/test';

import refuseWrites from '@tests/e2e/utils/refuse-writes';

/**
 * The `test` of every spec that may run on a deployed site (S18.7): a request that would write and
 * that no stub answers never leaves the browser, and the test fails. In all other runs it is the
 * plain `test` of Playwright.
 */
const readOnlyTest = base.extend({
  // Before every stub, because Playwright asks the newest handler first.
  context: async ({ context }, runTest): Promise<void> => {
    const refused = await refuseWrites(context);
    await runTest(context);
    base.expect(refused, 'requests that would have written to the deployed site').toEqual([]);
  },
});

export default readOnlyTest;
