import type { Page, Request, Route } from '@playwright/test';

import { buildAccessToken, buildToken } from '@tests/builders';
import fulfillWithRedirect from '@tests/e2e/utils/fulfill-with-redirect';

// REST stubs for the social sign-in specs (specs/social-sign-in, ADR-006). The start URL answers
// with a page that replaces itself with the provider's redirect back to the SPA, so a button
// click runs the whole round trip without leaving the app's origin; the credentialed callback
// answers with the documented user-service body or problem.
export const E2E_STATE = 'e2e-state';

const START_PATH = /\/api\/auth\/social\/([^/]+)$/u;
const CALLBACK_PATH = /\/api\/auth\/social\/([^/]+)\/callback$/u;

export interface StartedSignIn {
  readonly provider: string;
}

export interface CompletedSignIn {
  readonly provider: string;
  readonly code: string | null;
  readonly state: string | null;
}

export interface CallbackAnswer {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

const providerOf = (request: Request, path: RegExp): string =>
  path.exec(new URL(request.url()).pathname)?.[1] ?? '';

const corsHeadersOf = (request: Request): Record<string, string> => ({
  'Access-Control-Allow-Origin': request.headers().origin ?? '*',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'GET',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id',
});

const isStart = (url: URL): boolean => START_PATH.test(url.pathname);
const isCallback = (url: URL): boolean => CALLBACK_PATH.test(url.pathname);

// The provider sends the state back with `answer`: `code=<code>` for a consent by default, or
// `error=access_denied` for a denial.
export async function answerInitiate(
  page: Page,
  code: string,
  answer = `code=${code}`
): Promise<StartedSignIn[]> {
  const seen: StartedSignIn[] = [];
  await page.route(isStart, async (route: Route) => {
    const provider = providerOf(route.request(), START_PATH);
    seen.push({ provider });
    const origin = new URL(page.url()).origin;
    const back = `${origin}/auth/callback/${provider}?${answer}&state=${E2E_STATE}`;
    return fulfillWithRedirect(route, back);
  });
  return seen;
}

export async function answerComplete(
  page: Page,
  answer: CallbackAnswer
): Promise<CompletedSignIn[]> {
  const seen: CompletedSignIn[] = [];
  await page.route(isCallback, async (route: Route) => {
    const request = route.request();
    const headers = corsHeadersOf(request);
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const { searchParams } = new URL(request.url());
    seen.push({
      provider: providerOf(request, CALLBACK_PATH),
      code: searchParams.get('code'),
      state: searchParams.get('state'),
    });
    const contentType = answer.status < 400 ? 'application/json' : 'application/problem+json';
    return route.fulfill({
      status: answer.status,
      headers,
      contentType,
      body: JSON.stringify(answer.body),
    });
  });
  return seen;
}

export const signedIn = (): CallbackAnswer => ({
  status: 200,
  body: { '2fa_enabled': false, access_token: buildAccessToken(), refresh_token: buildToken() },
});

export const twoFactor = (pendingSessionId: string): CallbackAnswer => ({
  status: 200,
  body: { '2fa_enabled': true, pending_session_id: pendingSessionId },
});

export const refused = (status: number, errorCode: string): CallbackAnswer => ({
  status,
  body: { type: 'about:blank', title: errorCode, status, detail: errorCode, error_code: errorCode },
});

export async function unreachableComplete(page: Page): Promise<void> {
  await page.route(isCallback, (route: Route) => route.abort('connectionrefused'));
}
