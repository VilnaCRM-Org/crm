/** The sign-in page and the address of the API that it uses (scripts/ci/check-public-api.mjs). */
import {
  addressProblems,
  originOf,
  parseCsp,
  parseRuntimeConfigScript,
} from '../deployed-site.mjs';
import { attributeOf, referencedFiles, shellMarkerProblems } from './html.mjs';
import { contentType, header, refusedByCloudflare, statusOf, text } from './http.mjs';

const PATH = '/api/graphql';

const answer = (response) =>
  refusedByCloudflare(response)
    ? `Cloudflare refused this check with ${response.status}`
    : `answered ${statusOf(response)}`;

const urlProblems = (value, { local, zone }) => {
  if (local && /^http:\/\/127\.0\.0\.1:\d+\/api\/graphql$/.test(value)) return [];

  const problems = addressProblems('graphqlUrl', value, zone);

  return problems.length > 0 || new URL(value).pathname === PATH
    ? problems
    : [`graphqlUrl must have the path ${PATH}: ${value}`];
};

/** The address that the page sends its GraphQL requests to, or nothing when it is wrong. */
export async function graphqlUrlOf({ request, report, options }) {
  const response = await request('GET', '/runtime-config.js');

  if (response.status !== 200) {
    report.fail(`/runtime-config.js ${answer(response)}`);
    return undefined;
  }

  const { config, problems } = parseRuntimeConfigScript(text(response));
  const all = config ? urlProblems(config.graphqlUrl, options) : problems;

  report.expect(
    all.length === 0,
    `the page sends its requests to ${config?.graphqlUrl}`,
    `/runtime-config.js: ${all.join('; ')}`
  );

  return all.length === 0 ? config.graphqlUrl : undefined;
}

/** The script tags that a browser runs: a preload link or a data block starts nothing. */
const runnableScripts = (html) =>
  (html.match(/<script\b[^>]*>/gi) ?? []).filter((tag) =>
    /^(module|(text|application)\/javascript)?$/i.test(attributeOf(tag, 'type') ?? '')
  );

/** The shell of the app, sent as HTML, with at least one script of its own to start it. */
const isShell = (page, origin) =>
  /^text\/html\s*(;|$)/i.test(contentType(page)) &&
  shellMarkerProblems(text(page)).length === 0 &&
  referencedFiles(runnableScripts(text(page)).join(''), origin).some((file) =>
    /^\/static\/.+\.js$/.test(file)
  );

/** A browser obeys every policy of a list and the first of two equal directives, so one is asked. */
const callsAllowed = (policy, origin) => {
  const { directives, repeated } = parseCsp(policy);
  const sources = directives['connect-src'] ?? [];

  return !policy.includes(',') && repeated.length === 0 && sources.includes(origin);
};

export async function checkSignInPage({ request, report, options }, url) {
  const page = await request('GET', '/sign-in');

  report.expect(
    page.status === 200 && isShell(page, options.origin),
    '/sign-in answers with the page',
    `/sign-in ${page.status === 200 ? 'answered without the page' : answer(page)}`
  );
  if (!url) return;

  report.expect(
    callsAllowed(header(page, 'content-security-policy'), originOf(url)),
    'the policy of the page lets it call the API',
    `/sign-in: the policy must have one connect-src, and it must name ${originOf(url)}`
  );
}
