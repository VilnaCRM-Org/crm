import type { BrowserContext, Route } from '@playwright/test';

const READING = new Set(['GET', 'HEAD', 'OPTIONS']);
// Cloudflare reports to itself from the pages that it changes; a test does not send that.
const CLOUDFLARE = '/cdn-cgi/';

/**
 * On a deployed site nothing but reading may leave the browser (S18.7). Register it before every
 * stub: Playwright asks the newest handler first, so only a request that no stub answered comes
 * here. It is aborted, and the returned list names it.
 */
export default async function refuseWrites(context: BrowserContext): Promise<string[]> {
  const refused: string[] = [];
  if (!process.env.DEPLOYED_SITE_URL) return refused;

  await context.route('**/*', async (route: Route) => {
    const request = route.request();
    if (READING.has(request.method())) return route.fallback();
    const { origin, pathname } = new URL(request.url());
    if (!pathname.startsWith(CLOUDFLARE)) refused.push(`${request.method()} ${origin}${pathname}`);
    return route.abort();
  });

  return refused;
}
