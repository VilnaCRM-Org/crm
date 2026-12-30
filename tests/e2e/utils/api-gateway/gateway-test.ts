import { MOCK_PHOTO } from '@tests/e2e/modules/user/features/settings/utils/avatar-stub';
import { test as base } from '@tests/e2e/utils/fixtures';
import { seedPreloadedAuthToken } from '@tests/utils/seed-preloaded-auth-token';

import startAppOrigin from './app-origin-server';
import { startGatewayMock, type GatewayMock } from './gateway-mock';
import { startLocalServer, type LocalServer } from './local-server';
import { stubUserService, type UserServiceStub } from './user-service-stub';

interface GatewayFixtures {
  /** Whether the signed-in account holds a role; a new account may have none yet. */
  readonly accountHasRole: boolean;
  /** The accounts service behind the gateway. */
  readonly userService: UserServiceStub;
  readonly gateway: GatewayMock;
  /** The public host of the photo bucket, which is not the gateway. */
  readonly photoHost: LocalServer;
}

/**
 * The site under test in front of a mock of the public API gateway, on two real origins. No request
 * is intercepted by Playwright, so the browser applies CORS itself: the two stubs every other spec
 * installs with `context.route` are switched off, because Playwright answers a preflight on behalf
 * of the server while a route handler is present.
 */
export const test = base.extend<GatewayFixtures>({
  accountHasRole: [true, { option: true }],
  // The `chromium` projects disable web security, and with it CORS and the preflight.
  launchOptions: [
    async ({ launchOptions }, runTest): Promise<void> => {
      await runTest({ ...launchOptions, args: [] });
    },
    { scope: 'worker' },
  ],
  currentUserBackend: async ({ browserName: _name }, runTest): Promise<void> => {
    await runTest();
  },
  signOutBackend: async ({ browserName: _name }, runTest): Promise<void> => {
    await runTest({ calls: [] });
  },
  // The build under test may carry a session; a blank token starts every visit signed out.
  page: async ({ page }, runTest): Promise<void> => {
    await seedPreloadedAuthToken(page, '');
    await runTest(page);
  },
  userService: async ({ browserName: _name }, runTest): Promise<void> => {
    await runTest(stubUserService());
  },
  gateway: async ({ userService, accountHasRole }, runTest): Promise<void> => {
    const gateway = await startGatewayMock({
      hasRole: () => accountHasRole,
      upstream: userService.upstream,
    });
    await runTest(gateway);
    await gateway.close();
  },
  photoHost: async ({ browserName: _name }, runTest): Promise<void> => {
    const host = await startLocalServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'image/webp' });
      response.end(MOCK_PHOTO);
    });
    await runTest(host);
    await host.close();
  },
  baseURL: async ({ baseURL, gateway, photoHost }, runTest): Promise<void> => {
    const app = await startAppOrigin(baseURL ?? '', () => gateway.origin, photoHost.origin);
    gateway.allowOrigin(app.origin);
    await runTest(app.origin);
    await app.close();
  },
});

export { expect } from '@tests/e2e/utils/fixtures';
