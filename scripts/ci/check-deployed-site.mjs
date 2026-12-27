#!/usr/bin/env node
/**
 * scripts/ci/check-deployed-site.mjs - proves that a deployed crm site is whole before it is
 * trusted (S18.7, S18.8; docs/runbooks/k8s-release-and-rollback.md). It sends GET and HEAD requests
 * only, so it may run against test, prod or a port-forward without changing anything.
 *
 * It checks, in this order:
 *   1. /version.json, sampled several times: 200, `no-store`, one commit, the expected one.
 *   2. /runtime-config.js: the generated script, `no-store`, valid addresses in the zone.
 *   3. The shell: every app route answers 200 with the same document (the single-page fallback),
 *      the title `VilnaCRM`, exactly one #root, and the headers of config/security-headers.json,
 *      the derived Content-Security-Policy and the robots header of the environment. An unknown
 *      address answers 404 with the shell (ADR 007) and the same headers, not 200.
 *      Its SHA-256 is the `indexSha256` of /version.json, which the image build writes. An image
 *      from before that field has no hash to compare.
 *   4. Every script, style and icon that the shell names: 200, the right type, not HTML, and
 *      `immutable` under /static/. With --previous, the same for the files under /static/ that the
 *      shell of that other site names: an open page of that release asks this one for them.
 *   5. A missing file under /static/: 404 (the image sends the shell with it, which is fine with
 *      that status), never 200, never cached, asked twice.
 *   6. /health, and HEAD on the shell, the files and the config, which must agree with GET.
 *   7. On a public https address only: plain http redirects for good, TLS 1.1 is refused, the
 *      certificate matches the name for at least 14 more days, brotli and gzip are answered.
 *
 * During a canary the public host answers each request from either version, so one run can see a
 * shell of one version and a file of the other. The run then exits 3 and says that its result is
 * void: it is neither a pass nor a failure of the site. Run it again when the rollout is done, or
 * against the canary Service with --direct (docs/runbooks/k8s-release-and-rollback.md).
 *
 * Usage: check-deployed-site.mjs <base-url> --env <test|prod> [--commit <sha>] [--direct]
 *          [--previous <base-url>] [--route <path>]... [--samples <n>] [--timeout <ms>] [--http-port <n>]
 *   --direct  the address is a Service or a pod, with no gateway in front: the headers that the
 *             route sets are not checked
 *   --previous  a site that still serves the previous release, prod for a release that is on test
 *   --http-port  the port of the plain http address, default 80
 * Exit: 0 passed, 1 a check failed, 2 wrong usage, 3 void (two versions answered).
 */

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baselineHeaders, loadPolicy } from './deployed-site.mjs';
import { checkFiles, checkMissingFiles } from './deployed-site/files.mjs';
import { client, statusOf } from './deployed-site/http.mjs';
import { parseOptions } from './deployed-site/options.mjs';
import { checkPreviousFiles } from './deployed-site/previous.mjs';
import { createReport, oneLine } from './deployed-site/report.mjs';
import { checkRuntimeConfig } from './deployed-site/runtime-config.mjs';
import { checkShell } from './deployed-site/shell.mjs';
import { checkTransport } from './deployed-site/transport.mjs';
import { changedVersion, servedCommit } from './deployed-site/version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

async function checkHealth({ request, report }) {
  const get = await request('GET', '/health');
  const head = await request('HEAD', '/health');

  report.expect(
    get.status === 200 && head.status === 200,
    '/health answers 200 to GET and HEAD',
    `/health: GET ${statusOf(get)}, HEAD ${statusOf(head)}`
  );
}

/** Runs the checks in the order above and returns the exit code. */
async function run(options) {
  const report = createReport(console.log);
  const policy = loadPolicy(resolve(root, 'config/security-headers.json'));
  const site = {
    options,
    report,
    policy,
    request: client(options),
    baseline: baselineHeaders(policy),
    seen: new Set(),
  };
  const { commit, rollout } = await servedCommit(site);

  if (rollout) return report.endVoid(rollout);
  if (!commit) return report.end();

  site.config = await checkRuntimeConfig(site);

  const files = await checkShell(site, commit);

  await checkFiles(site, files);
  await checkPreviousFiles(site, commit);
  await checkMissingFiles(site);
  await checkHealth(site);

  if (options.origin.startsWith('https:') && !options.direct) await checkTransport(site, files);

  const changed = await changedVersion(site, commit);

  if (changed) return report.endVoid(changed);

  return report.end(
    `${options.origin}: ${options.routes.length} routes and ${files.length} files answer as the deployed site must`
  );
}

const options = parseOptions(process.argv.slice(2));

try {
  process.exitCode = await run(options);
} catch (error) {
  console.error(`check-deployed-site: ${oneLine(error.stack ?? error)}`);
  process.exitCode = 1;
}
