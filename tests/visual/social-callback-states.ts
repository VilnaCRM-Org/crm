import type { Page, Route } from '@playwright/test';

import type { ScreenSize } from './constants';

const STATE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const CALLBACK = '/auth/callback/google';
const CALLBACK_PATH = /\/api\/auth\/social\/google\/callback$/u;

type CallbackAnswer = 'none' | 'never' | 'expired' | 'unreachable';

export interface SocialCallbackShot {
  readonly name: string;
  readonly url: string;
  readonly complete: CallbackAnswer;
}

export const socialCallbackShots: ReadonlyArray<SocialCallbackShot> = [
  {
    name: 'social-callback-loading',
    url: `${CALLBACK}?code=visual&state=${STATE}`,
    complete: 'never',
  },
  {
    name: 'social-callback-cancelled',
    url: `${CALLBACK}?error=access_denied&state=${STATE}`,
    complete: 'none',
  },
  {
    name: 'social-callback-expired',
    url: `${CALLBACK}?code=visual&state=${STATE}`,
    complete: 'expired',
  },
  {
    name: 'social-callback-unavailable',
    url: `${CALLBACK}?code=visual&state=${STATE}`,
    complete: 'unreachable',
  },
];

export const socialCallbackScreens: ReadonlyArray<ScreenSize> = [
  { width: 1440, height: 940, name: 'desktop' },
  { width: 1024, height: 1366, name: 'tablet' },
  { width: 375, height: 1082, name: 'mobile' },
];

const EXPIRED_PROBLEM = JSON.stringify({
  type: 'about:blank',
  title: 'Invalid state',
  status: 422,
  detail: 'Invalid state',
  error_code: 'invalid_state',
});

// 'never' leaves the request unanswered, so the page stays on its loading view.
async function answerCallback(route: Route, answer: CallbackAnswer): Promise<void> {
  const request = route.request();
  const headers = {
    'Access-Control-Allow-Origin': request.headers().origin ?? '*',
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id',
  };
  if (request.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers });
    return;
  }
  if (answer === 'unreachable') await route.abort('connectionrefused');
  if (answer === 'expired') {
    await route.fulfill({
      status: 422,
      headers,
      contentType: 'application/problem+json',
      body: EXPIRED_PROBLEM,
    });
  }
}

export async function arrangeSocialCallback(page: Page, shot: SocialCallbackShot): Promise<void> {
  if (shot.complete !== 'none') {
    await page.route(
      (url) => CALLBACK_PATH.test(url.pathname),
      (route) => answerCallback(route, shot.complete)
    );
  }
}
