import { APP_CONFIG_ELEMENT_ID } from '@/config/runtime/app-config-source';

import { startLocalServer, type LocalServer } from './local-server';

const CONFIG_BLOCK = new RegExp(
  `(<script[^>]*\\bid="${APP_CONFIG_ELEMENT_ID}"[^>]*>)[\\s\\S]*?(</script>)`
);

// What describes the bytes on the wire between this server and the site, not the document.
const HOP_HEADERS = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'keep-alive',
  'transfer-encoding',
]);

/**
 * Serves the site under test from its own origin, with the gateway in the runtime config and in
 * `connect-src` and `img-src`, as the container start and the chart do it. The photo host is in
 * `img-src` alone, like `avatarOrigin` of the chart. It replaces
 * `page.route`: while a page has a route handler, Playwright answers CORS preflights itself, and
 * the preflight is what the gateway specs are about.
 */
export default async function startAppOrigin(
  siteUrl: string,
  gatewayOrigin: () => string,
  photoOrigin: string
): Promise<LocalServer> {
  const withGateway = (html: string): string => {
    if (!CONFIG_BLOCK.test(html)) {
      throw new Error(`The served document has no #${APP_CONFIG_ELEMENT_ID} block.`);
    }
    const config = JSON.stringify({
      apiBaseUrl: gatewayOrigin(),
      graphqlUrl: `${gatewayOrigin()}/api/graphql`,
      notificationEventsUrl: gatewayOrigin(),
      flags: {},
    });
    return html.replace(CONFIG_BLOCK, (_match, open, close) => `${open}${config}${close}`);
  };
  const policyFor = (policy: string): string =>
    policy
      .replace(/\b(connect-src|img-src) 'self'/g, `$& ${gatewayOrigin()}`)
      .replace(/\bimg-src 'self'/, `$& ${photoOrigin}`);

  return startLocalServer(async (request, response) => {
    const accept = request.headers.accept ?? '*/*';
    const answer = await fetch(new URL(request.url ?? '/', siteUrl), { headers: { accept } });
    const isDocument = (answer.headers.get('content-type') ?? '').includes('text/html');
    answer.headers.forEach((value, name) => {
      if (HOP_HEADERS.has(name)) return;
      response.setHeader(name, name === 'content-security-policy' ? policyFor(value) : value);
    });
    response.writeHead(answer.status);
    response.end(
      isDocument ? withGateway(await answer.text()) : Buffer.from(await answer.arrayBuffer())
    );
  });
}
