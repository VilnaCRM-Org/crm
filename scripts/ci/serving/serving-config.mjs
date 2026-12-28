/**
 * The static-web-server configuration of the cluster image (issue #417).
 *
 * It is rendered while the image is built, because the server cannot tell an existing file from a
 * missing one when it sets a header: a rule for `/static/**` also covers the 404 of a file that is
 * gone, and a browser or CDN would keep that answer for a year. So everything below /static/ is
 * `no-store`, and one last rule names exactly the files that the image holds.
 */

const STATIC_PREFIX = '/static/';
const CSP_HEADER = 'Content-Security-Policy';
const CACHE_CONTROL = 'Cache-Control';
const NO_STORE = 'no-store';
/** Letters that mean only themselves in a glob, a TOML string and a URL path. */
const PLAIN_PATH = /^\/[A-Za-z0-9._~@/-]+$/;

const quote = (value) => JSON.stringify(value);

function rule(source, headers) {
  const lines = headers.map(({ key, value }) => `${key} = ${quote(value)}`);

  return ['[[advanced.headers]]', `source = ${quote(source)}`, '[advanced.headers.headers]']
    .concat(lines)
    .join('\n');
}

function rewrite(source) {
  return `[[advanced.rewrites]]\nsource = ${quote(source)}\ndestination = "/index.html"`;
}

const cacheRule = (source, value) => rule(source, [{ key: CACHE_CONTROL, value }]);

function general({ root, port }) {
  return [
    '[general]',
    'host = "0.0.0.0"',
    `port = ${port}`,
    `root = ${quote(root)}`,
    // The app shell with status 404: the router shows its own page for an unknown address.
    `page404 = ${quote(`${root}/index.html`)}`,
    'cache-control-headers = false',
    'security-headers = false',
    'compression = false',
    'compression-static = true',
    'directory-listing = false',
    'redirect-trailing-slash = false',
    'ignore-hidden-files = false',
    'disable-symlinks = true',
    'health = true',
    'metrics = false',
    // Nothing of a request may reach the pod log: at `warn` the server writes whole URIs with
    // their queries. The config file overrides SERVER_LOG_* and the command line.
    'log-level = "error"',
    'log-remote-address = false',
    'log-x-real-ip = false',
    'log-forwarded-for = false',
  ].join('\n');
}

function assertPlainPaths(paths) {
  const unsafe = paths.find((path) => !PLAIN_PATH.test(path));

  if (unsafe !== undefined) {
    throw new Error(`serving-config: ${quote(unsafe)} is not a plain path`);
  }
}

function cacheValue(headers, source) {
  const found = headers.cacheControl.find((entry) => entry.source === source);

  if (!found) throw new Error(`config/security-headers.json has no cacheControl for ${source}`);

  return found.value;
}

/** The headers of every response. The chart sends the Content-Security-Policy (docs/serving.md). */
function baseHeaders(headers) {
  const all = [...headers.response.headers, ...headers.document.headers];

  if (all.some(({ key }) => key.toLowerCase() === CSP_HEADER.toLowerCase())) {
    throw new Error(`serving-config: ${CSP_HEADER} belongs to the route of the environment`);
  }

  return [...all, { key: CACHE_CONTROL, value: cacheValue(headers, '/index.html') }];
}

/**
 * @param {object} input
 * @param {object} input.policy config/serving-policy.json
 * @param {object} input.headers config/security-headers.json, already checked by loadPolicy()
 * @param {string[]} input.files every served file as a path from the root, `/static/js/a.js`
 */
export function buildServingConfig({ policy, headers, files }) {
  const immutable = files.filter((path) => path.startsWith(STATIC_PREFIX)).sort();

  assertPlainPaths(immutable);
  if (immutable.length === 0) throw new Error('serving-config: no file below /static/');

  const manifest = '/site.webmanifest';

  return `${[
    general(policy),
    ...policy.shellRoutes.flatMap((route) => [rewrite(route), rewrite(`${route}/`)]),
    rule('**', baseHeaders(headers)),
    cacheRule(manifest, cacheValue(headers, manifest)),
    ...policy.noStore.map((path) => cacheRule(path, NO_STORE)),
    cacheRule(`${STATIC_PREFIX}**`, NO_STORE),
    cacheRule(`{${immutable.join(',')}}`, cacheValue(headers, `${STATIC_PREFIX}**`)),
  ].join('\n\n')}\n`;
}
