#!/usr/bin/env node
/**
 * scripts/mockoon-social-oauth.js - add the user-service social sign-in REST flow, mock OAuth
 * provider consent pages and the account-linking start to the Mockoon environment imported from
 * the pinned OpenAPI spec (specs/social-sign-in, specs/social-account-linking,
 * specs/user-service-v292-wiring).
 *
 * WHY: user-service v2.9.2 runs social sign-in over REST. GET /api/auth/social/{provider} sets the
 * flow-binding cookie and redirects to the provider; the provider redirects to the SPA's
 * /auth/callback/{provider}; the SPA then calls GET /api/auth/social/{provider}/callback. The
 * spec's own examples point at hosts that do not resolve, so this overlay answers both: the start
 * redirects to a local consent page with one link per outcome, and the callback answers each
 * scenario code the way user-service would. It is a stand-in for the provider and for those two
 * user-service routes, nothing else.
 *
 * Account linking starts over REST (POST /api/social-identities/{provider}/link) and answers with
 * a link consent page here. Its outcomes go to the SPA callback like a real provider redirect; the
 * linking popup forwards them to the callback route, which sends it on to the SPA's
 * /auth/social-link relay route with ?social_link=<result>&provider=<provider>. Credentialed
 * requests and their preflights reflect only a local Origin, and the redirects only go back to a
 * local Referer.
 *
 * Run by scripts/docker/mockoon-entrypoint.sh at container start:
 *   node scripts/mockoon-social-oauth.js <imported-env.json> <output-env.json>
 */

'use strict';

const crypto = require('crypto');
const fs = require('fs');

const CONSENT_ENDPOINT = '__mock-oauth/:provider/authorize';
const LINK_CONSENT_ENDPOINT = '__mock-oauth/:provider/link';
const LINK_START_ENDPOINT = 'api/social-identities/:provider/link';
const START_ENDPOINT = 'api/auth/social/:provider';
const CALLBACK_ENDPOINT = 'api/auth/social/:provider/callback';
const LINK_RETURN_PATH = 'auth/social-link';
const CALLBACK_PATH = 'auth/callback';
const REDIRECT_URI = "{{queryParam 'redirect_uri'}}";
const STATE = "{{queryParam 'state'}}";
const RETURN_ORIGIN = "{{queryParam 'origin'}}";
const PROVIDER = "{{urlParam 'provider'}}";
const ORIGIN = "{{header 'Origin'}}";
const HOST = "{{header 'Host'}}";
const REFERER = "{{header 'Referer'}}";
const NEW_STATE = '{{uuid}}';
const LINK_CODE_PREFIX = 'mock-link-';

// One link per outcome, scenario code -> link text; the callback route answers each code the way
// user-service does.
const SCENARIOS = Object.freeze({
  'mock-success': 'Allow',
  'mock-2fa': 'Allow (2FA account)',
  'mock-expired': 'Expired state',
  'mock-unverified': 'Unverified email',
  'mock-no-email': 'No email shared',
  'mock-duplicate': 'Duplicate email',
  'mock-unlinked': 'Unlinked by the account',
  'mock-unavailable': 'Provider unavailable',
});

// Scenario code -> the callback's answer: [status, error_code or null, detail].
const SCENARIO_ANSWERS = Object.freeze({
  'mock-success': [200, null, ''],
  'mock-2fa': [200, null, ''],
  'mock-expired': [422, 'invalid_state', 'Invalid or already consumed OAuth state'],
  'mock-unverified': [422, 'unverified_provider_email', 'Provider email is not verified.'],
  'mock-no-email': [422, 'provider_email_unavailable', 'Provider did not share an email.'],
  'mock-duplicate': [
    409,
    'duplicate_email',
    'Email address matches multiple local users; automatic linking is blocked.',
  ],
  'mock-unlinked': [409, 'social_identity_unlinked', 'This sign-in method was unlinked.'],
  'mock-unavailable': [503, 'provider_unavailable', 'OAuth provider error: mock provider is down.'],
});

const SIGNED_IN_BODY = JSON.stringify({
  '2fa_enabled': false,
  access_token: 'mock-access-{{uuid}}',
  refresh_token: 'mock-refresh-{{uuid}}',
});
const PENDING_BODY = JSON.stringify({ '2fa_enabled': true, pending_session_id: '{{uuid}}' });

// One link per `social_link` result user-service can send the linking popup back with.
const LINK_RESULTS = Object.freeze({
  linked: 'Allow',
  cancelled: 'Deny',
  link_session_ended: 'Link session ended',
  provider_already_linked: 'Provider already linked',
  provider_account_already_linked: 'Account linked to another user',
  provider_unavailable: 'Provider unavailable',
});

// Every reflected value is constrained before the page renders, so nothing a request carries can
// inject markup: a local SPA callback URL for a known provider, a v4 UUID state, a known provider,
// a local SPA origin to send a linking popup back to, and a plain host name for the start's answer.
// The query values are tested as the page renders them: a rule on the query itself passes when any
// one of a repeated parameter's values matches, while the page renders them all as a JSON array.
const PROVIDERS = '(google|github|facebook|twitter)';
const PROVIDER_PATTERN = `^${PROVIDERS}$`;
const LOCAL_ORIGIN = 'https?://(localhost|[a-z0-9-]+\\.localhost)(:[0-9]{1,5})?';
const REDIRECT_URI_PATTERN = `^${LOCAL_ORIGIN}/auth/callback/${PROVIDERS}$`;
const STATE_PATTERN = '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
const ORIGIN_PATTERN = `^${LOCAL_ORIGIN}$`;
const REFERER_PATTERN = `^${LOCAL_ORIGIN}/$`;
const HOST_PATTERN = '^[a-z0-9.-]+(:[0-9]{1,5})?$';
const BEARER_PATTERN = '^Bearer \\S+$';
const CORS_REQUEST_HEADERS = 'Authorization, Content-Type, X-Request-Id, X-Correlation-Id';

function fail(message) {
  throw new Error(`mockoon-social-oauth: ${message}`);
}

function page(title, links) {
  return [
    '<!doctype html>',
    '<html lang="en">',
    `<head><meta charset="utf-8"><title>${title}</title></head>`,
    '<body>',
    `<main><h1>${title}</h1>`,
    '<p>Local stand-in for the provider screen. Pick an outcome:</p>',
    `<ul>${links.join('')}</ul></main>`,
    '</body>',
    '</html>',
  ].join('\n');
}

function consentPage() {
  const links = Object.entries(SCENARIOS).map(
    ([code, label]) =>
      `<li><a href="${REDIRECT_URI}?code=${code}&amp;state=${STATE}">${label}</a></li>`
  );
  links.push(`<li><a href="${REDIRECT_URI}?error=access_denied&amp;state=${STATE}">Deny</a></li>`);

  return page(`Mock ${PROVIDER} consent`, links);
}

function linkOutcomeQuery(result) {
  return result === 'cancelled'
    ? `error=access_denied&amp;state=${NEW_STATE}`
    : `code=${LINK_CODE_PREFIX}${result}&amp;state=${NEW_STATE}`;
}

function linkConsentPage() {
  const back = `${RETURN_ORIGIN}/${CALLBACK_PATH}/${PROVIDER}`;
  const links = Object.entries(LINK_RESULTS).map(
    ([result, label]) => `<li><a href="${back}?${linkOutcomeQuery(result)}">${label}</a></li>`
  );

  return page(`Mock ${PROVIDER} link consent`, links);
}

function rule(target, modifier, value, invert = false) {
  return { target, modifier, value, invert, operator: 'regex' };
}

function response(overrides) {
  return {
    uuid: crypto.randomUUID(),
    latency: 0,
    bodyType: 'INLINE',
    filePath: '',
    databucketID: '',
    sendFileAsBody: false,
    disableTemplating: false,
    fallbackTo404: false,
    crudKey: 'id',
    callbacks: [],
    ...overrides,
  };
}

function corsHeaders(extra) {
  return [
    { key: 'Access-Control-Allow-Origin', value: ORIGIN },
    { key: 'Access-Control-Allow-Credentials', value: 'true' },
    { key: 'Vary', value: 'Origin' },
    ...extra,
  ];
}

function route(method, endpoint, documentation, responses) {
  return {
    uuid: crypto.randomUUID(),
    type: 'http',
    documentation,
    method,
    endpoint,
    responses,
    responseMode: null,
    streamingMode: null,
    streamingInterval: 0,
  };
}

function htmlPage(body, label, rules) {
  return response({
    body,
    statusCode: 200,
    label,
    headers: [{ key: 'Content-Type', value: 'text/html; charset=utf-8' }],
    rules,
    rulesOperator: 'AND',
    default: false,
  });
}

function rejected(body, label) {
  return response({
    body,
    statusCode: 400,
    label,
    headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }],
    rules: [],
    rulesOperator: 'OR',
    default: true,
  });
}

function problem(status, detail, errorCode) {
  const body = { type: `/errors/${status}`, title: 'An error occurred', detail, status };
  return JSON.stringify(errorCode ? { ...body, error_code: errorCode } : body);
}

function consentRoute() {
  return route('get', CONSENT_ENDPOINT, 'Mock OAuth provider consent page (social sign-in).', [
    htmlPage(consentPage(), 'Consent page', [
      rule('params', 'provider', PROVIDER_PATTERN),
      rule('templating', REDIRECT_URI, REDIRECT_URI_PATTERN),
      rule('templating', STATE, STATE_PATTERN),
    ]),
    rejected('Invalid mock consent request.', 'Rejected consent request'),
  ]);
}

function linkConsentRoute() {
  return route(
    'get',
    LINK_CONSENT_ENDPOINT,
    'Mock OAuth provider consent page (social account linking).',
    [
      htmlPage(linkConsentPage(), 'Link consent page', [
        rule('params', 'provider', PROVIDER_PATTERN),
        rule('templating', RETURN_ORIGIN, ORIGIN_PATTERN),
      ]),
      rejected('Invalid mock link consent request.', 'Rejected link consent request'),
    ]
  );
}

function linkStartRoute() {
  const json = { key: 'Content-Type', value: 'application/problem+json' };
  return route('post', LINK_START_ENDPOINT, 'Starts linking a social provider (mock).', [
    response({
      body: JSON.stringify({
        authorization_url: `http://${HOST}/${LINK_CONSENT_ENDPOINT.replace(':provider', PROVIDER)}?origin=${ORIGIN}`,
      }),
      statusCode: 200,
      label: 'Authorization URL of the mock link consent page',
      headers: corsHeaders([
        { key: 'Content-Type', value: 'application/json' },
        { key: 'Cache-Control', value: 'no-store' },
      ]),
      rules: [
        rule('params', 'provider', PROVIDER_PATTERN),
        rule('header', 'Origin', ORIGIN_PATTERN),
        rule('header', 'Host', HOST_PATTERN),
        rule('header', 'Authorization', BEARER_PATTERN),
      ],
      rulesOperator: 'AND',
      default: false,
    }),
    response({
      body: problem(401, 'Authentication required.'),
      statusCode: 401,
      label: 'No bearer token',
      headers: corsHeaders([json]),
      rules: [rule('header', 'Origin', ORIGIN_PATTERN)],
      rulesOperator: 'AND',
      default: false,
    }),
    rejected('Invalid mock link request.', 'Rejected link request'),
  ]);
}

function preflightRoute(endpoint, methods, label) {
  return route('options', endpoint, `CORS preflight of the mock ${label}.`, [
    response({
      body: '',
      statusCode: 204,
      label: 'Credentialed preflight from a local origin',
      headers: corsHeaders([
        { key: 'Access-Control-Allow-Methods', value: methods },
        { key: 'Access-Control-Allow-Headers', value: CORS_REQUEST_HEADERS },
      ]),
      rules: [rule('header', 'Origin', ORIGIN_PATTERN)],
      rulesOperator: 'AND',
      default: false,
    }),
    rejected(`Invalid mock ${label} preflight.`, `Rejected ${label} preflight`),
  ]);
}

function redirect(location, label, rules, extraHeaders = []) {
  return response({
    body: '',
    statusCode: 302,
    label,
    headers: [
      { key: 'Location', value: location },
      { key: 'Cache-Control', value: 'no-store' },
      ...extraHeaders,
    ],
    rules,
    rulesOperator: 'AND',
    default: false,
  });
}

function startRoute() {
  const consent = `http://${HOST}/${CONSENT_ENDPOINT.replace(':provider', PROVIDER)}`;
  const redirectUri = `${REFERER}${CALLBACK_PATH}/${PROVIDER}`;
  const cookie = `oauth_flow_binding=${NEW_STATE}; Path=/api/auth/social; HttpOnly; SameSite=Lax`;
  return route('get', START_ENDPOINT, 'Starts social sign-in (mock user-service).', [
    redirect(
      `${consent}?redirect_uri=${redirectUri}&state=${NEW_STATE}`,
      'Redirect to the mock consent page',
      [
        rule('params', 'provider', PROVIDER_PATTERN),
        rule('header', 'Referer', REFERER_PATTERN),
        rule('header', 'Host', HOST_PATTERN),
      ],
      [{ key: 'Set-Cookie', value: cookie }]
    ),
    response({
      body: problem(400, 'Unsupported OAuth provider.', 'unsupported_provider'),
      statusCode: 400,
      label: 'Unsupported provider',
      headers: [{ key: 'Content-Type', value: 'application/problem+json' }],
      rules: [rule('params', 'provider', PROVIDER_PATTERN, true)],
      rulesOperator: 'AND',
      default: false,
    }),
    rejected('Invalid mock social sign-in start.', 'Rejected social sign-in start'),
  ]);
}

function linkReturns() {
  const back = `${REFERER}${LINK_RETURN_PATH}`;
  const local = rule('header', 'Referer', REFERER_PATTERN);
  return Object.keys(LINK_RESULTS).map((result) =>
    redirect(
      `${back}?social_link=${result}&provider=${PROVIDER}`,
      `Link flow: ${result}`,
      result === 'cancelled'
        ? [rule('query', 'error', '^access_denied$'), local]
        : [rule('query', 'code', `^${LINK_CODE_PREFIX}${result}$`), local]
    )
  );
}

function signInAnswer(code) {
  const [status, errorCode, detail] = SCENARIO_ANSWERS[code];
  const json = status === 200;
  return response({
    body: json
      ? code === 'mock-2fa'
        ? PENDING_BODY
        : SIGNED_IN_BODY
      : problem(status, detail, errorCode),
    statusCode: status,
    label: `Sign-in flow: ${code}`,
    headers: corsHeaders([
      { key: 'Content-Type', value: json ? 'application/json' : 'application/problem+json' },
      { key: 'Cache-Control', value: 'no-store' },
    ]),
    rules: [rule('query', 'code', `^${code}$`), rule('header', 'Origin', ORIGIN_PATTERN)],
    rulesOperator: 'AND',
    default: false,
  });
}

function callbackRoute() {
  return route(
    'get',
    CALLBACK_ENDPOINT,
    'Finishes social sign-in or linking (mock user-service).',
    [
      ...linkReturns(),
      ...Object.keys(SCENARIOS).map(signInAnswer),
      rejected('Invalid mock social sign-in callback.', 'Rejected social sign-in callback'),
    ]
  );
}

function addMockRoutes(environment) {
  const owned = [CONSENT_ENDPOINT, LINK_CONSENT_ENDPOINT];
  const declared = environment.routes.find(({ endpoint }) => owned.includes(endpoint));
  if (declared)
    fail(`the imported spec already declares ${declared.endpoint}; delete this overlay.`);
  const routes = [
    consentRoute(),
    linkConsentRoute(),
    preflightRoute(LINK_START_ENDPOINT, 'POST, OPTIONS', 'link'),
    linkStartRoute(),
    startRoute(),
    preflightRoute(CALLBACK_ENDPOINT, 'GET, OPTIONS', 'social sign-in callback'),
    callbackRoute(),
  ];

  return {
    ...environment,
    routes: [...routes, ...environment.routes],
    rootChildren: [
      ...routes.map(({ uuid }) => ({ type: 'route', uuid })),
      ...environment.rootChildren,
    ],
  };
}

function main(argv) {
  const [input, output] = argv;
  if (!input || !output) fail('usage: mockoon-social-oauth.js <imported.json> <output.json>');
  const merged = addMockRoutes(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, `${JSON.stringify(merged, null, 2)}\n`);
  process.stdout.write(
    'mockoon-social-oauth: added the social sign-in routes, the consent pages and the link start\n'
  );
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  }
}

module.exports = {
  BEARER_PATTERN,
  CORS_REQUEST_HEADERS,
  HOST_PATTERN,
  LINK_RESULTS,
  ORIGIN_PATTERN,
  PROVIDER_PATTERN,
  REDIRECT_URI_PATTERN,
  REFERER_PATTERN,
  SCENARIO_ANSWERS,
  STATE_PATTERN,
  SCENARIOS,
  addMockRoutes,
  corsHeaders,
  main,
  problem,
  rejected,
  response,
  route,
  rule,
};
