import type { Locator, Page, Route } from '@playwright/test';

import { expect } from '@tests/e2e/utils/fixtures';
import fulfillWithRedirect from '@tests/e2e/utils/fulfill-with-redirect';
import { t } from '@tests/e2e/utils/initialize-localization';

const GRAPHQL_URL = '**/graphql';

const START_URL = '**/api/social-identities/*/link';

const CALLBACK_PATH = /\/api\/auth\/social\/([^/]+)\/callback$/u;

export const START = 'StartSocialLink';

export const CALLBACK = 'SocialLinkCallback';

export interface SocialLinkStartProblem {
  readonly status: number;
  readonly detail: string;
  readonly error_code?: string;
}

export interface SocialLinkReplies {
  readonly linked?: readonly string[];
  readonly result?: string;
  readonly listFailures?: number;
  readonly startProblem?: SocialLinkStartProblem;
  readonly unlinkError?: string;
  readonly unlinkMessage?: string;
}

export interface SocialLinkCall {
  readonly operation: string;
  readonly input: Record<string, string>;
}

const json = (route: Route, body: unknown): Promise<void> =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

const refusal = (code: string, message = 'refused'): object => ({
  data: null,
  errors: [{ message, extensions: { code } }],
});

const identities = (providers: readonly string[]): object => ({
  data: { socialIdentities: { edges: providers.map((provider) => ({ node: { provider } })) } },
});

const unlinked = ({ unlinkError, unlinkMessage }: SocialLinkReplies): object =>
  unlinkError === undefined
    ? { data: { unlinkSocialIdentityUser: { user: { success: true } } } }
    : refusal(unlinkError, unlinkMessage);

async function routeGraphql(
  page: Page,
  calls: SocialLinkCall[],
  replies: SocialLinkReplies
): Promise<void> {
  let failuresLeft = replies.listFailures ?? 0;
  const responders: Record<string, () => object> = {
    SocialIdentities: () => {
      failuresLeft -= 1;
      return failuresLeft >= 0 ? refusal('UNAVAILABLE') : identities(replies.linked ?? []);
    },
    UnlinkSocialIdentityUser: () => unlinked(replies),
  };
  await page.route(GRAPHQL_URL, async (route: Route) => {
    const body = route.request().postDataJSON() as {
      operationName?: string;
      variables?: { input?: Record<string, string> };
    };
    const operation = body.operationName ?? '';
    const respond = responders[operation];
    if (respond === undefined) return route.fallback();
    calls.push({ operation, input: body.variables?.input ?? {} });
    return json(route, respond());
  });
}

// user-service would send the popup to the provider, which redirects back to the SPA's callback
// page, so the stubbed authorization URL is that redirect already. The marked popup hands it on to
// the user-service callback, which this stub answers with the redirect to the link relay page.
async function routeStart(
  page: Page,
  calls: SocialLinkCall[],
  replies: SocialLinkReplies
): Promise<void> {
  await page.route(START_URL, async (route: Route) => {
    const request = route.request();
    const { origin } = new URL(page.url());
    const provider = new URL(request.url()).pathname.split('/').at(-2) ?? '';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id',
    };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push({ operation: START, input: { provider } });
    const problem = replies.startProblem;
    if (problem !== undefined) {
      return route.fulfill({
        status: problem.status,
        headers: cors,
        contentType: 'application/problem+json',
        body: JSON.stringify({ title: 'An error occurred', ...problem }),
      });
    }
    const back = new URLSearchParams({ code: 'e2e-link-code', state: 'e2e-link-state' });
    return route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({
        authorization_url: `${origin}/auth/callback/${provider}?${back.toString()}`,
      }),
    });
  });
}

async function routeCallback(
  page: Page,
  calls: SocialLinkCall[],
  replies: SocialLinkReplies
): Promise<void> {
  await page.context().route(
    (url) => CALLBACK_PATH.test(url.pathname),
    async (route: Route) => {
      const url = new URL(route.request().url());
      const provider = CALLBACK_PATH.exec(url.pathname)?.[1] ?? '';
      const { origin } = new URL(page.url());
      calls.push({
        operation: CALLBACK,
        input: {
          provider,
          code: url.searchParams.get('code') ?? '',
          state: url.searchParams.get('state') ?? '',
        },
      });
      const query = new URLSearchParams({ social_link: replies.result ?? 'linked', provider });
      return fulfillWithRedirect(route, `${origin}/auth/social-link?${query.toString()}`);
    }
  );
}

export async function stubSocialLinks(
  page: Page,
  replies: SocialLinkReplies = {}
): Promise<SocialLinkCall[]> {
  const calls: SocialLinkCall[] = [];
  await routeGraphql(page, calls, replies);
  await routeStart(page, calls, replies);
  await routeCallback(page, calls, replies);
  return calls;
}

export const linkButton = (page: Page, provider: string): Locator =>
  page.getByRole('button', { name: t('settings.social.link', { provider }), exact: true });

export const unlinkButton = (page: Page, provider: string): Locator =>
  page.getByRole('button', { name: t('settings.social.unlink', { provider }), exact: true });

export const unlinkRow = (page: Page, provider: string): Locator =>
  page.getByRole('group', {
    name: t('settings.social.unlink_question', { provider }),
    exact: true,
  });

export const confirmUnlinkButton = (page: Page, provider: string): Locator =>
  unlinkRow(page, provider).getByRole('button', {
    name: t('settings.social.unlink_confirm'),
    exact: true,
  });

export const cancelUnlinkButton = (page: Page, provider: string): Locator =>
  unlinkRow(page, provider).getByRole('button', {
    name: t('settings.social.unlink_cancel'),
    exact: true,
  });

export const countOf = (calls: readonly SocialLinkCall[], operation: string): number =>
  calls.filter((call) => call.operation === operation).length;

export async function openSocialLinks(page: Page): Promise<void> {
  await page.goto('/settings', { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('heading', { level: 2, name: t('settings.social.heading'), exact: true })
  ).toBeVisible();
}
