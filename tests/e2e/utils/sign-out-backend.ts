import type { BrowserContext, Route } from '@playwright/test';

const SIGN_OUT_URL = '**/api/signout';

export interface RecordedSignOut {
  readonly authorization: string | undefined;
  readonly body: string | null;
}

export interface SignOutBackend {
  readonly calls: RecordedSignOut[];
}

const corsHeadersOf = (route: Route): Record<string, string> => ({
  'Access-Control-Allow-Origin': route.request().headers().origin ?? '*',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id',
});

export default async function stubSignOutBackend(context: BrowserContext): Promise<SignOutBackend> {
  const calls: RecordedSignOut[] = [];
  await context.route(SIGN_OUT_URL, async (route: Route) => {
    const request = route.request();
    const headers = corsHeadersOf(route);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    calls.push({ authorization: request.headers().authorization, body: request.postData() });
    return route.fulfill({ status: 204, headers });
  });
  return { calls };
}
