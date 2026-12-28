// Prints the description of a healthy deployed crm site for deployed-site-origin.mjs.
// Usage: node deployed-site-healthy.mjs <test|prod> <commit>
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baselineHeaders, expectedCsp } from '../../../scripts/ci/deployed-site.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const [env, commit] = process.argv.slice(2);
const policy = JSON.parse(readFileSync(resolve(root, 'config/security-headers.json'), 'utf8'));
const zone = env === 'prod' ? 'vilnacrm.com' : 'vilnacrmtest.com';
const config = {
  apiBaseUrl: `https://api.${zone}`,
  flags: {},
  graphqlUrl: `https://api.${zone}/api/graphql`,
  notificationEventsUrl: `https://api.${zone}`,
};
const route = {
  ...Object.fromEntries(baselineHeaders(policy)),
  'content-security-policy': expectedCsp(policy, config),
  ...(env === 'test' ? { 'x-robots-tag': 'noindex' } : {}),
};
const asset = (type) => ({
  headers: {
    'content-type': type,
    'cache-control': 'public, max-age=31536000, immutable',
    ...route,
  },
  body: 'x',
});
const shell = [
  '<!doctype html><html><head>',
  '<title>VilnaCRM</title>',
  '<script id="app-runtime-config" type="application/json">{ "flags": {} }</script>',
  '<script src="/runtime-config.js"></script>',
  '<script defer src="/static/js/index.abc12345.js"></script>',
  '<link rel="stylesheet" href="/static/css/index.abc12345.css">',
  '<link rel="icon" href="/favicon.ico">',
  '</head><body><div id="root"></div></body></html>',
].join('');
const shellEntry = {
  headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', ...route },
  body: shell,
};
const script = `document.getElementById("app-runtime-config").textContent = ${JSON.stringify(JSON.stringify(config))};`;

// The routes that the image lists as app routes answer 200. Any other address answers 404 with the
// same shell (ADR 007 of the image).
const routes = ['/sign-in', '/sign-in/', '/sign-up', '/password-recovery', '/settings', '/boards'];

console.log(
  JSON.stringify({
    ...Object.fromEntries(routes.map((path) => [path, shellEntry])),
    $fallback: { ...shellEntry, status: 404 },
    $missing: {
      status: 404,
      headers: { 'content-type': 'text/plain', 'cache-control': 'no-store', ...route },
      body: 'not found',
    },
    '/': shellEntry,
    '/version.json': {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({
        commit,
        indexSha256: createHash('sha256').update(shell).digest('hex'),
      }),
    },
    '/runtime-config.js': {
      headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store', ...route },
      body: script,
    },
    '/health': { headers: { 'content-type': 'text/plain' }, body: 'OK' },
    '/static/js/index.abc12345.js': asset('text/javascript; charset=utf-8'),
    '/static/css/index.abc12345.css': asset('text/css; charset=utf-8'),
    '/favicon.ico': {
      headers: { 'content-type': 'image/x-icon', 'cache-control': 'no-cache', ...route },
      body: 'x',
    },
  })
);
