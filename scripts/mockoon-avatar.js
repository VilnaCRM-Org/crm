#!/usr/bin/env node
/**
 * scripts/mockoon-avatar.js - answer the profile-photo routes of the Mockoon environment with
 * responses the local SPA can use (PR #416, story S8).
 *
 * WHY: the pinned spec declares POST/DELETE /api/users/{id}/avatar and GET /api/avatars/{key},
 * and the import answers them with the spec's examples: an avatarUrl on https://localhost, which
 * the local stack does not serve, and a JSON example in place of an image. This overlay answers
 * the upload with an avatarUrl on the host the request reached, the removal with 204, and the
 * photo route with a real WebP file the image ships at AVATAR_FILE. Upload and removal are
 * bearer-authenticated, non-credentialed cross-origin calls, so they and their preflight reflect
 * only a local Origin.
 *
 * Run by scripts/docker/mockoon-entrypoint.sh at container start, after the OAuth overlay:
 *   node scripts/mockoon-avatar.js <environment.json> <output-env.json>
 */

'use strict';

const fs = require('fs');

const {
  BEARER_PATTERN,
  CORS_REQUEST_HEADERS,
  HOST_PATTERN,
  ORIGIN_PATTERN,
  corsHeaders,
  problem,
  rejected,
  response,
  route,
  rule,
} = require('./mockoon-social-oauth');

const AVATAR_ENDPOINT = 'api/users/:id/avatar';
const PHOTO_ENDPOINT = 'api/avatars/:key';
const AVATAR_FILE = '/app/mock-avatar.webp';
const STORED_AVATAR_NAME = '0123456789abcdef0123456789abcdef.webp';
const USER_ID_PATTERN = '^[0-9A-Za-z-]{1,64}$';
const STORED_AVATAR_PATTERN = '^[a-f0-9]{32}\\.webp$';
const MULTIPART_PATTERN = '^multipart/form-data; *boundary=';
const USER_ID = "{{urlParam 'id'}}";
const HOST = "{{header 'Host'}}";

function fail(message) {
  throw new Error(`mockoon-avatar: ${message}`);
}

function ownerRules() {
  return [
    rule('params', 'id', USER_ID_PATTERN),
    rule('header', 'Origin', ORIGIN_PATTERN),
    rule('header', 'Authorization', BEARER_PATTERN),
  ];
}

function unauthenticated() {
  return response({
    body: problem(401, 'Authentication required.'),
    statusCode: 401,
    label: 'No bearer token',
    headers: corsHeaders([{ key: 'Content-Type', value: 'application/problem+json' }]),
    rules: [rule('header', 'Origin', ORIGIN_PATTERN)],
    rulesOperator: 'AND',
    default: false,
  });
}

function uploadRoute() {
  return route('post', AVATAR_ENDPOINT, 'Uploads the profile photo (mock).', [
    response({
      body: JSON.stringify({
        id: USER_ID,
        avatarUrl: `http://${HOST}/api/avatars/${STORED_AVATAR_NAME}`,
      }),
      statusCode: 200,
      label: 'Photo stored, served by the mock photo route',
      headers: corsHeaders([
        { key: 'Content-Type', value: 'application/json' },
        { key: 'Cache-Control', value: 'no-store' },
      ]),
      rules: [
        ...ownerRules(),
        rule('header', 'Host', HOST_PATTERN),
        rule('header', 'Content-Type', MULTIPART_PATTERN),
      ],
      rulesOperator: 'AND',
      default: false,
    }),
    unauthenticated(),
    rejected('Invalid mock avatar upload.', 'Rejected avatar upload'),
  ]);
}

function removeRoute() {
  return route('delete', AVATAR_ENDPOINT, 'Removes the profile photo (mock).', [
    response({
      body: '',
      statusCode: 204,
      label: 'Photo removed',
      headers: corsHeaders([]),
      rules: ownerRules(),
      rulesOperator: 'AND',
      default: false,
    }),
    unauthenticated(),
    rejected('Invalid mock avatar removal.', 'Rejected avatar removal'),
  ]);
}

function preflightRoute() {
  return route('options', AVATAR_ENDPOINT, 'CORS preflight of the mock avatar routes.', [
    response({
      body: '',
      statusCode: 204,
      label: 'Preflight from a local origin',
      headers: corsHeaders([
        { key: 'Access-Control-Allow-Methods', value: 'POST, DELETE, OPTIONS' },
        { key: 'Access-Control-Allow-Headers', value: CORS_REQUEST_HEADERS },
      ]),
      rules: [rule('header', 'Origin', ORIGIN_PATTERN)],
      rulesOperator: 'AND',
      default: false,
    }),
    rejected('Invalid mock avatar preflight.', 'Rejected avatar preflight'),
  ]);
}

function photoRoute() {
  return route('get', PHOTO_ENDPOINT, 'Serves a stored profile photo (mock).', [
    response({
      body: '',
      bodyType: 'FILE',
      filePath: AVATAR_FILE,
      statusCode: 200,
      label: 'The mock photo, whatever the key',
      headers: [
        { key: 'Content-Type', value: 'image/webp' },
        { key: 'Cache-Control', value: 'public, max-age=60' },
        { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
      ],
      rules: [rule('params', 'key', STORED_AVATAR_PATTERN)],
      rulesOperator: 'AND',
      default: false,
    }),
    response({
      body: problem(404, 'Avatar not found.'),
      statusCode: 404,
      label: 'Unknown key',
      headers: [{ key: 'Content-Type', value: 'application/problem+json' }],
      rules: [],
      rulesOperator: 'OR',
      default: true,
    }),
  ]);
}

function addAvatarRoutes(environment) {
  const routes = [preflightRoute(), uploadRoute(), removeRoute(), photoRoute()];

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
  if (!input || !output) fail('usage: mockoon-avatar.js <environment.json> <output.json>');
  const merged = addAvatarRoutes(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, `${JSON.stringify(merged, null, 2)}\n`);
  process.stdout.write('mockoon-avatar: answered the avatar routes and the photo route\n');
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
  AVATAR_FILE,
  STORED_AVATAR_NAME,
  STORED_AVATAR_PATTERN,
  MULTIPART_PATTERN,
  USER_ID_PATTERN,
  addAvatarRoutes,
  main,
};
