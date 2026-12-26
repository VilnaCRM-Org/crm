/**
 * What the browser logs because Cloudflare adds scripts to the pages of a deployed site and the
 * Content-Security-Policy of the CRM blocks them (docs/serving.md). The site itself does not cause
 * these lines, so the console guard passes over them there, and only there.
 */
const ANALYTICS =
  /^Loading the script 'https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\//;
const INLINE = /^Executing inline script violates the following Content Security Policy directive /;

const cloudflareConsoleErrors: readonly RegExp[] = process.env.DEPLOYED_SITE_URL
  ? [ANALYTICS, INLINE]
  : [];

export default cloudflareConsoleErrors;
