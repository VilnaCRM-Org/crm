import { faker } from '@faker-js/faker';
import type { Locator, Page } from '@playwright/test';

import {
  buildBroadcastEvent,
  buildBroadcastResult,
  buildBroadcastStreamBody,
  buildBroadcastValidationError,
} from '@tests/builders/broadcast-event';
import {
  signInToSettings,
  stubProfile,
} from '@tests/e2e/modules/user/features/settings/utils/profile-stub';
import {
  openLoadedSettings,
  unreadDescription,
} from '@tests/e2e/modules/user/features/settings/utils/settings-page';
import { bellOf, expectShellReady } from '@tests/e2e/utils/app-shell';
import {
  type SubscriptionRequest,
  stubBroadcastSubscription,
} from '@tests/e2e/utils/broadcast-subscription-stub';
import { test, expect } from '@tests/e2e/utils/fixtures';
import { t } from '@tests/e2e/utils/initialize-localization';
import {
  type NotificationFootprint,
  watchNotificationFootprint,
} from '@tests/e2e/utils/notification-footprint';
import { overrideRuntimeConfig } from '@tests/utils/override-runtime-config';

const DESKTOP = { width: 1440, height: 900 };

const DOCUMENT =
  'subscription ($types: [String!]!, $lastEventId: String) ' +
  '{ events(types: $types, lastEventId: $lastEventId) { id type data } }';

const NEW_VERSION = t('notification_center.broadcast.new_version');

const badgeOf = (page: Page): Locator => page.getByRole('banner').getByText(/^\d+$/);

const urlOf = (entry: SubscriptionRequest | undefined): URL => new URL(entry?.url ?? 'about:blank');

const variablesOf = (params: URLSearchParams): unknown =>
  JSON.parse(params.get('variables') ?? 'null');

const historyOf = async (page: Page): Promise<Locator> => {
  const id = await bellOf(page).getAttribute('aria-controls');
  return page.locator(`[id="${id ?? ''}"]`);
};

const apiPathsOf = (urls: readonly string[], origin: string): string[] =>
  urls
    .map((url) => new URL(url))
    .filter((url) => url.origin === origin && url.pathname.startsWith('/api/'))
    .map((url) => url.pathname);

const bodyOf = (text: string): string =>
  buildBroadcastStreamBody([
    {
      event: 'next',
      id: '1',
      data: buildBroadcastResult({
        position: '1',
        envelope: buildBroadcastEvent({ data: { code: 'new_version', text } }),
      }),
    },
    { event: 'next', data: buildBroadcastValidationError() },
    { event: 'complete' },
  ]);

test.describe('Broadcast subscription (issue #408)', () => {
  test.use({ viewport: DESKTOP, timezoneId: 'UTC' });

  const text = faker.lorem.sentence();
  let footprint: NotificationFootprint;
  let log: SubscriptionRequest[];
  let requests: string[];
  let sockets: string[];
  let origin: string;

  test.beforeEach(async ({ page, baseURL }) => {
    requests = [];
    sockets = [];
    origin = new URL('/', baseURL).origin;
    footprint = await watchNotificationFootprint(page);
    page.on('request', (request) => requests.push(request.url()));
    page.on('websocket', (socket) => sockets.push(socket.url()));
    await overrideRuntimeConfig(page, {
      notificationEventsUrl: origin,
      flags: { broadcastEvents: true },
    });
    log = await stubBroadcastSubscription(page, bodyOf(text));
    await signInToSettings(page);
    await stubProfile(page);
    await openLoadedSettings(page);
    await expectShellReady(page);
  });

  test('subscribes through GraphQL only', async ({ page }) => {
    await expect(badgeOf(page)).toHaveText('2');

    expect(log.map(({ method }) => method)).toEqual(['GET']);
    expect(log.map((entry) => urlOf(entry).pathname)).toEqual(['/api/graphql']);
    expect(log.map(({ headers }) => headers.accept)).toEqual([
      expect.stringContaining('text/event-stream'),
    ]);
    expect(log.map(({ headers }) => Object.keys(headers).includes('last-event-id'))).toEqual([
      false,
    ]);
    const params = urlOf(log[0]).searchParams;
    expect([...params.keys()].sort()).toEqual(['query', 'variables']);
    expect(params.get('query')).toBe(DOCUMENT);
    expect(variablesOf(params)).toEqual({ types: ['crm.broadcast'] });
    expect([...new Set(apiPathsOf(requests, origin))]).toEqual(['/api/graphql']);
    expect([...requests, ...sockets].filter((url) => url.includes('/api/events/'))).toEqual([]);
    expect(footprint.notificationRequests()).toEqual([]);
  });

  test('a broadcast raises the bell and persists nothing', async ({ page }) => {
    await expect(badgeOf(page)).toHaveText('2');
    await expect(bellOf(page)).toHaveAccessibleDescription(unreadDescription(2));

    await bellOf(page).click();
    const history = await historyOf(page);

    await expect(history.locator('li').first()).toContainText(NEW_VERSION);
    await expect(page.getByText(text)).toHaveCount(0);
    expect(await footprint.notificationStorageWrites()).toEqual([]);
  });
});
