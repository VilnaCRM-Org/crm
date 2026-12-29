#!/usr/bin/env node
/**
 * scripts/ci/check-public-api.mjs - proves from outside that the CRM reaches its public API, for the
 * hour after the API opens (issue #417; docs/runbooks/public-api-launch.md). It needs no account.
 *
 * It checks, in this order:
 *   1. GET /sign-in: 200 with the shell and its script, whose policy lets the page call the API.
 *   2. GET /runtime-config.js: `graphqlUrl` is `/api/graphql` on a host of the zone.
 *   3. The preflight of a browser for the sign-in: 204 for the CRM, with its method and headers and
 *      without credentials. A site that is not the CRM gets no permission.
 *   4. One sign-in that must be refused: `Invalid credentials.` with status 401, readable by the
 *      page, without a session or a cookie.
 *
 * The sign-in uses a new random address under example.invalid, which can belong to nobody. It
 * creates no account and sends no mail. user-service writes one audit entry and counts one failure
 * for that address, as for any refused sign-in. It is sent once and never repeated.
 *
 * The output has statuses and header values, never the body of an answer.
 *
 * Usage: check-public-api.mjs <base-url> --env <test|prod> [--timeout <ms>]
 * Exit: 0 passed, 1 a check failed, 2 wrong usage.
 */
import { parseArgs } from 'node:util';

import { HOSTS, ZONES } from './deployed-site.mjs';
import { checkPreflight, checkRefusedSignIn } from './deployed-site/public-api.mjs';
import { client } from './deployed-site/http.mjs';
import { checkSignInPage, graphqlUrlOf } from './deployed-site/sign-in-page.mjs';
import { createReport, oneLine } from './deployed-site/report.mjs';

/** The CRM gives up after this time (REACT_APP_REQUEST_TIMEOUT_MS), so a slower API is broken. */
const CRM_TIMEOUT = '10000';
const LOOPBACK = /^http:\/\/127\.0\.0\.1:\d+$/;

function usage(message) {
  console.error(`check-public-api: ${message}`);
  console.error('usage: check-public-api.mjs <base-url> --env <test|prod> [--timeout <ms>]');
  process.exit(2);
}

function parse(args) {
  try {
    return parseArgs({
      args,
      allowPositionals: true,
      options: { env: { type: 'string' }, timeout: { type: 'string', default: CRM_TIMEOUT } },
    });
  } catch (error) {
    return usage(error.message);
  }
}

/** The address decides where the sign-in goes, so only the site of the environment is accepted. */
function parseOptions(argv) {
  const { values, positionals } = parse(argv);
  const { env } = values;
  const timeout = Number(values.timeout);

  if (!Object.hasOwn(ZONES, env ?? '')) usage('--env must be test or prod');
  if (!Number.isInteger(timeout) || timeout < 100) usage('--timeout is at least 100 ms');

  const site = `https://${HOSTS[env]}`;
  const origin = (positionals[0] ?? '').replace(/\/$/, '');
  const local = LOOPBACK.test(origin);

  if (positionals.length !== 1 || (origin !== site && !local)) {
    usage(`the address must be ${site} or http://127.0.0.1:<port>`);
  }

  return { origin, local, zone: ZONES[env], timeout };
}

async function run(options) {
  const report = createReport(console.log, 'the CRM cannot use its public API');
  const site = { options, report, request: client(options) };
  const url = await graphqlUrlOf(site);

  await checkSignInPage(site, url);

  if (url) {
    await checkPreflight(site, url);
    await checkRefusedSignIn(site, url);
  }

  return report.end(url && `${options.origin} reaches ${url}`);
}

const options = parseOptions(process.argv.slice(2));

try {
  process.exitCode = await run(options);
} catch (error) {
  console.error(`check-public-api: ${oneLine(error.stack ?? error)}`);
  process.exitCode = 1;
}
