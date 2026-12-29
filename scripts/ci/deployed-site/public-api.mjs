/** The public API as the browser of the CRM meets it (scripts/ci/check-public-api.mjs). */
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { header, problemsOf, refusedByCloudflare, statusOf } from './http.mjs';

const HEADERS = ['authorization', 'content-type', 'x-correlation-id', 'x-request-id'];
const CORS_REJECTED = '/problems/cors_rejected';
const STRANGER = 'https://not-the-crm.invalid';
/** The document that the CRM itself sends. */
const SIGN_IN = readFileSync(
  new URL(
    '../../../src/modules/user/features/auth/repositories/sign-in-user.graphql',
    import.meta.url
  ),
  'utf8'
);
/** Cookies that Cloudflare may put on any answer. They hold no session of the CRM. */
const CLOUDFLARE_COOKIES = ['__cf_bm', '_cfuvid'];

/** One request, never repeated: a second sign-in would count a second failure. */
async function send(url, timeout, init) {
  try {
    const response = await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
      headers: { 'user-agent': 'crm-public-api-check', ...init.headers },
    });

    return { status: response.status, headers: response.headers, body: await response.text() };
  } catch (error) {
    return { status: 0, headers: new Headers(), body: '', error: String(error.cause ?? error) };
  }
}

function parsed(body) {
  try {
    return JSON.parse(body) ?? {};
  } catch {
    return {};
  }
}

const listOf = (response, name) =>
  header(response, name)
    .split(',')
    .map((entry) => entry.trim().toLowerCase());

const refusal = (response) => [
  refusedByCloudflare(response),
  'Cloudflare probably refused this check itself, not the API',
];

/** What stops the page of the CRM from reading the answer. */
const readProblems = (response, origin) => [
  [
    header(response, 'access-control-allow-origin') !== origin,
    `access-control-allow-origin is "${header(response, 'access-control-allow-origin')}"`,
  ],
  [
    header(response, 'access-control-allow-credentials') !== '',
    'credentials are allowed, although GraphQL needs none',
  ],
];

const preflight = (url, { timeout }, origin) =>
  send(url, timeout, {
    method: 'OPTIONS',
    headers: {
      origin,
      'access-control-request-method': 'POST',
      'access-control-request-headers': HEADERS.join(','),
    },
  });

export async function checkPreflight({ report, options }, url) {
  const own = await preflight(url, options, options.origin);
  const allowed = listOf(own, 'access-control-allow-headers');
  const missing = HEADERS.filter((name) => !allowed.includes(name));
  const problems = problemsOf([
    refusal(own),
    [own.status !== 204, `answered ${statusOf(own)}, expected 204`],
    ...readProblems(own, options.origin),
    [!listOf(own, 'access-control-allow-methods').includes('post'), 'POST is not allowed'],
    [missing.length > 0, `not allowed: ${missing.join(', ')}`],
  ]);

  report.expect(
    problems.length === 0,
    'the preflight lets the CRM sign in',
    `the preflight of the CRM: ${problems.join('; ')}`
  );

  const other = await preflight(url, options, STRANGER);

  report.expect(
    other.status === 403 &&
      header(other, 'access-control-allow-origin') === '' &&
      parsed(other.body).type === CORS_REJECTED,
    'the preflight of another site is refused',
    `the preflight of another site answered ${statusOf(other)}, expected 403 cors_rejected and no permission`
  );
}

/** The names only: a value could be a session. */
const cookiesOf = (response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => /^\s*([^=;\s]+)\s*=/.exec(cookie)?.[1] ?? '(unnamed)')
    .filter((name) => !CLOUDFLARE_COOKIES.includes(name));

/** Whether the answer is the one error of an unknown address or a wrong password. */
function isRefused({ data, errors }) {
  if (data?.signInUser || !Array.isArray(errors) || errors.length !== 1) return false;

  const [error] = errors;

  return error?.message === 'Invalid credentials.' && error.extensions?.status === 401;
}

export async function checkRefusedSignIn({ report, options }, url) {
  const requestId = randomUUID();
  const input = {
    email: `launch-check-${randomBytes(8).toString('hex')}@example.invalid`,
    password: `Aa1-${randomBytes(16).toString('hex')}`,
    rememberMe: false,
    clientMutationId: randomUUID(),
  };
  const response = await send(url, options.timeout, {
    method: 'POST',
    headers: {
      origin: options.origin,
      accept: 'application/json',
      'content-type': 'application/json',
      'x-request-id': requestId,
      'x-correlation-id': randomUUID(),
    },
    body: JSON.stringify({
      operationName: 'SignInUser',
      query: SIGN_IN,
      variables: { input },
    }),
  });
  const cookies = cookiesOf(response);
  const problems = problemsOf([
    refusal(response),
    [response.status !== 200, `answered ${statusOf(response)}, expected 200`],
    [
      response.status === 200 && !isRefused(parsed(response.body)),
      'the answer is not the refusal "Invalid credentials." with status 401',
    ],
    ...readProblems(response, options.origin),
    [cookies.length > 0, `a refused sign-in set a cookie: ${cookies.join(', ')}`],
  ]);

  report.expect(
    problems.length === 0,
    'an unknown address is refused, and the page can read why',
    `the refused sign-in (x-request-id ${requestId}): ${problems.join('; ')}`
  );
}
