/** The app shell of a deployed site: every route, an unknown address, and what the document names. */
import { createHash, randomBytes } from 'node:crypto';

import { cspProblems } from '../deployed-site.mjs';

import { withoutCloudflareScript } from './cloudflare.mjs';
import { referencedFiles, shellMarkerProblems, tagsWithId } from './html.mjs';
import {
  cacheControl,
  contentType,
  header,
  isEmptyWith,
  problemsOf,
  statusOf,
  text,
} from './http.mjs';
import { commitOf, indexHashOf, versionProblem } from './version.mjs';

/** An address that no route knows. The image answers it with the shell and status 404 (ADR 007). */
const UNKNOWN_ROUTE = '/no/such/route';

const sha = (content) => createHash('sha256').update(content).digest('hex');
/** A Service or a pod has no Cloudflare in front, so nothing may be added to its documents. */
const documentHash = ({ body }, { options }) =>
  sha(options.direct ? body : withoutCloudflareScript(body.toString('latin1')));
/** The bytes as the image holds them: latin1 keeps every byte through the text and back. */
const servedHash = ({ body }, { options }) =>
  sha(
    options.direct ? body : Buffer.from(withoutCloudflareScript(body.toString('latin1')), 'latin1')
  );
const isScript = (file) => /\.m?js$/.test(file);

const documentProblems = (response, status) =>
  problemsOf([
    [response.status !== status, `expected ${status}, got ${statusOf(response)}`],
    [!/text\/html/i.test(contentType(response)), `type "${contentType(response)}" is not HTML`],
  ]);

const cacheProblems = (response) =>
  problemsOf([
    [
      !/no-cache|no-store|must-revalidate|max-age=0/i.test(cacheControl(response)),
      `cache-control "${cacheControl(response)}" lets it be reused unchecked`,
    ],
  ]);

/** The problems of the headers that the route sets on a page; none are expected with --direct. */
function routeHeaderProblems(response, { options, baseline, policy, config }) {
  if (options.direct) return [];

  const robots = header(response, 'x-robots-tag');
  const csp = header(response, 'content-security-policy');

  return [
    ...problemsOf(
      baseline.map(([name, value]) => [
        header(response, name) !== value,
        `${name} is "${header(response, name)}", expected "${value}"`,
      ])
    ),
    ...(config ? cspProblems(csp, policy, config) : []),
    ...problemsOf([
      [options.env === 'test' && !/noindex/i.test(robots), 'test must send X-Robots-Tag: noindex'],
      [options.env === 'prod' && robots, `prod must not send X-Robots-Tag, got "${robots}"`],
      [
        header(response, 'last-modified'),
        'Last-Modified must be removed, or a rolled-back page stays cached',
      ],
    ]),
  ];
}

async function checkRoutes(site, shell) {
  const shellHash = documentHash(shell, site);

  for (const route of site.options.routes) {
    const response = route === '/' ? shell : await site.request('GET', route);
    const problems = [
      ...documentProblems(response, 200),
      ...problemsOf([
        [documentHash(response, site) !== shellHash, 'the document differs from the shell of /'],
      ]),
      ...shellMarkerProblems(text(response)),
      ...cacheProblems(response),
      ...(response.status === 200 ? routeHeaderProblems(response, site) : []),
    ];

    site.report.expect(
      problems.length === 0,
      `${route} answers the shell`,
      `${route}: ${problems.join('; ')}`
    );
  }
}

/**
 * An address that no route knows: the shell again, but with status 404, so that no crawler keeps it.
 * Its size may differ from the shell of /, so the documents are not compared byte for byte.
 */
async function checkUnknownRoute(site) {
  const path = `${UNKNOWN_ROUTE}-${randomBytes(4).toString('hex')}`;
  const response = await site.request('GET', path);
  const head = await site.request('HEAD', path);
  const html = text(response);
  const problems = [
    ...documentProblems(response, 404),
    ...cacheProblems(response),
    ...shellMarkerProblems(html),
    ...problemsOf([
      [tagsWithId(html, 'app-runtime-config').length === 0, 'no #app-runtime-config block'],
    ]),
    ...routeHeaderProblems(response, site),
    ...problemsOf([
      [!isEmptyWith(head, 404), `HEAD answers ${statusOf(head)} with ${head.body.length} bytes`],
    ]),
  ];

  site.report.expect(
    problems.length === 0,
    `${UNKNOWN_ROUTE}-<random> answers 404 with the shell`,
    `${UNKNOWN_ROUTE}-<random>: ${problems.join('; ')}`
  );
}

/** Why the shell is not the one that its /version.json names; nothing for an image without the field. */
export function shellHashProblem(site, shell, version) {
  const expected = indexHashOf(version);
  const served = servedHash(shell, site);

  if (expected === undefined || served === expected) return undefined;

  return `the SHA-256 of the shell is ${served}, but /version.json names ${expected}`;
}

/** The shell is the one that the release was built with: nothing on the way changed or replaced it. */
async function checkShellHash(site, shell, commit) {
  const { request, report } = site;
  const version = await request('GET', '/version.json');
  const problem = versionProblem(version);

  if (problem) {
    report.fail(problem);

    return;
  }

  // The hash of another release says nothing about this shell. changedVersion then makes the run void.
  site.seen.add(commitOf(version));
  if (commitOf(version) !== commit) return;

  if (indexHashOf(version) === undefined) {
    report.ok('/version.json names no indexSha256: the image is older than the field');

    return;
  }

  const mismatch = shellHashProblem(site, shell, version);

  report.expect(!mismatch, 'the shell has the SHA-256 that /version.json names', mismatch);
}

function checkDocument(report, html, files) {
  const scripts = files.filter(isScript);
  const config = scripts.indexOf('/runtime-config.js');
  const statics = files.filter((file) => file.startsWith('/static/'));

  report.expect(
    tagsWithId(html, 'app-runtime-config', 'script').length > 0,
    'the shell holds the #app-runtime-config block',
    'the shell has no #app-runtime-config block: the runtime config has nowhere to go'
  );
  report.expect(
    config !== -1,
    'the shell loads /runtime-config.js',
    'the shell does not load /runtime-config.js: the mounted config would never be read'
  );
  report.expect(
    config !== -1 && config < scripts.findIndex((file) => file.startsWith('/static/')),
    'the config script comes before the bundle',
    'the config script must come before the first script under /static/'
  );
  report.expect(
    !/localhost|127\.0\.0\.1/i.test(html),
    'the shell names no local address',
    'the shell names a local address'
  );
  report.expect(
    statics.some(isScript),
    `the shell names ${statics.length} file(s) under /static/`,
    'the shell names no script under /static/'
  );
}

/** Checks the shell and returns the files that it names. */
export async function checkShell(site, commit) {
  const { request, report, options } = site;
  const shell = await request('GET', '/');

  await checkRoutes(site, shell);
  await checkShellHash(site, shell, commit);
  await checkUnknownRoute(site);

  const head = await request('HEAD', '/');

  report.expect(
    isEmptyWith(head, 200) && contentType(head) === contentType(shell),
    'HEAD / agrees with GET and has no body',
    `HEAD /: status ${statusOf(head)}, ${head.body.length} bytes, type "${contentType(head)}"`
  );

  const html = text(shell);
  const files = referencedFiles(html, options.origin);

  checkDocument(report, html, files);

  return files;
}
