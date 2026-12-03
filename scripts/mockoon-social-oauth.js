#!/usr/bin/env node
/**
 * scripts/mockoon-social-oauth.js - add mock OAuth provider consent pages and the account-linking
 * start to the Mockoon environment imported from the pinned OpenAPI spec (specs/social-sign-in,
 * specs/social-account-linking).
 *
 * WHY: social sign-in runs through the user-service GraphQL mutations, which the local Apollo mock
 * answers (docker/apollo-server/lib/social-sign-in-resolvers.ts). In OAUTH_MODE=mock that mock's
 * authorization URL points here instead of at Google or GitHub: a page with one link per outcome,
 * each sending the browser back to the `redirect_uri` it was given with a scenario code and the
 * `state` it was given. This is a stand-in for the provider, not for user-service.
 *
 * Account linking starts over REST (POST /api/social-identities/{provider}/link). The spec's own
 * example answer points at a host that does not resolve, so the overlay answers it with a link
 * consent page here instead. Each outcome on that page sends the browser where user-service would:
 * the SPA's /auth/social-link relay route with ?social_link=<result>&provider=<provider>. The start
 * is credentialed, so it and its preflight reflect only a local Origin.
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
const LINK_RETURN_PATH = '/auth/social-link';
const REDIRECT_URI = "{{queryParam 'redirect_uri'}}";
const STATE = "{{queryParam 'state'}}";
const RETURN_ORIGIN = "{{queryParam 'origin'}}";
const PROVIDER = "{{urlParam 'provider'}}";
const ORIGIN = "{{header 'Origin'}}";
const HOST = "{{header 'Host'}}";

// One link per outcome, scenario code -> link text; the Apollo mock maps each code to its
// user-service answer.
const SCENARIOS = Object.freeze({
  'mock-success': 'Allow',
  'mock-2fa': 'Allow (2FA account)',
  'mock-expired': 'Expired state',
  'mock-unverified': 'Unverified email',
  'mock-no-email': 'No email shared',
  'mock-duplicate': 'Duplicate email',
  'mock-unavailable': 'Provider unavailable',
});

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

function linkConsentPage() {
  const back = `${RETURN_ORIGIN}${LINK_RETURN_PATH}`;
  const links = Object.entries(LINK_RESULTS).map(
    ([result, label]) =>
      `<li><a href="${back}?social_link=${result}&amp;provider=${PROVIDER}">${label}</a></li>`
  );

  return page(`Mock ${PROVIDER} link consent`, links);
}

function rule(target, modifier, value) {
  return { target, modifier, value, invert: false, operator: 'regex' };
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

function problem(status, detail) {
  return JSON.stringify({ type: `/errors/${status}`, title: 'An error occurred', detail, status });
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

function linkStartPreflightRoute() {
  return route('options', LINK_START_ENDPOINT, 'CORS preflight of the mock link start.', [
    response({
      body: '',
      statusCode: 204,
      label: 'Credentialed preflight from a local origin',
      headers: corsHeaders([
        { key: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' },
        { key: 'Access-Control-Allow-Headers', value: CORS_REQUEST_HEADERS },
      ]),
      rules: [rule('header', 'Origin', ORIGIN_PATTERN)],
      rulesOperator: 'AND',
      default: false,
    }),
    rejected('Invalid mock link preflight.', 'Rejected link preflight'),
  ]);
}

function addMockRoutes(environment) {
  const owned = [CONSENT_ENDPOINT, LINK_CONSENT_ENDPOINT];
  const declared = environment.routes.find(({ endpoint }) => owned.includes(endpoint));
  if (declared)
    fail(`the imported spec already declares ${declared.endpoint}; delete this overlay.`);
  const routes = [consentRoute(), linkConsentRoute(), linkStartPreflightRoute(), linkStartRoute()];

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
  process.stdout.write('mockoon-social-oauth: added the mock consent pages and the link start\n');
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
