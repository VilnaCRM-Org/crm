import type { Page } from '@playwright/test';

export interface SubscriptionRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
}

const SUBSCRIPTION_PATH = '/api/graphql';

export async function stubBroadcastSubscription(
  page: Page,
  body: string
): Promise<SubscriptionRequest[]> {
  const log: SubscriptionRequest[] = [];
  await page.route(
    (url) => url.pathname === SUBSCRIPTION_PATH,
    (route) => {
      const request = route.request();
      log.push({ method: request.method(), url: request.url(), headers: request.headers() });
      if (request.method() !== 'GET') return route.fallback();

      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
        body,
      });
    }
  );

  return log;
}
