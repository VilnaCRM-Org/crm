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
 *   4. Every script, style and icon that the shell names: 200, the right type, not HTML, and
 *      `immutable` under /static/.
 *   5. A missing file under /static/: 404 (the image sends the shell with it, which is fine with
 *      that status), never 200, never cached, asked twice.
 *   6. /health, and HEAD on the shell, the files and the config, which must agree with GET.
 *
 * During a canary the public host answers each request from either version, so one run can see a
 * shell of one version and a file of the other. The run then exits 3 and says that its result is
 * void: it is neither a pass nor a failure of the site. Run it again when the rollout is done, or
 * against the canary Service with --direct (docs/runbooks/k8s-release-and-rollback.md).
 *
 * Usage: check-deployed-site.mjs <base-url> --env <test|prod> [--commit <sha>] [--direct]
 *          [--route <path>]... [--samples <n>] [--timeout <ms>]
 *   --direct  the address is a Service or a pod, with no gateway in front: the headers that the
 *             route sets are not checked
 * Exit: 0 passed, 1 a check failed, 2 wrong usage, 3 void (two versions answered).
 */

import { createHash, randomBytes } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import {
  ZONES,
  baselineHeaders,
  cspProblems,
  loadPolicy,
  parseRuntimeConfigScript,
  runtimeConfigProblems,
} from './deployed-site.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DEFAULT_ROUTES = [
  '/',
  '/sign-in',
  '/sign-in/',
  '/sign-up',
  '/password-recovery',
  '/settings',
  '/boards',
];
/** An address that no route knows. The image answers it with the shell and status 404 (ADR 007). */
export const UNKNOWN_ROUTE = '/no/such/route';
const TITLE = 'VilnaCRM';
const VOID = 3;

function usage(message) {
  console.error(`check-deployed-site: ${message}`);
  console.error(
    'usage: check-deployed-site.mjs <base-url> --env <test|prod> [--commit <40-hex sha>] [--direct]\n' +
      '         [--route <path>]... [--samples <n>] [--timeout <ms>]'
  );
  process.exit(2);
}

function parseOptions(argv) {
  let parsed;

  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        env: { type: 'string' },
        commit: { type: 'string' },
        direct: { type: 'boolean', default: false },
        route: { type: 'string', multiple: true },
        samples: { type: 'string', default: '10' },
        timeout: { type: 'string', default: '20000' },
      },
    });
  } catch (error) {
    return usage(error.message);
  }

  const { values, positionals } = parsed;
  const [base] = positionals;

  if (positionals.length !== 1) return usage('exactly one base URL is required');
  if (!Object.hasOwn(ZONES, values.env ?? '')) return usage('--env must be test or prod');
  if (values.commit !== undefined && !/^[0-9a-f]{40}$/.test(values.commit)) {
    return usage('--commit must be a 40-character lowercase SHA');
  }

  let url;

  try {
    url = new URL(base);
  } catch {
    return usage(`not an absolute URL: ${base}`);
  }

  if (!['http:', 'https:'].includes(url.protocol))
    return usage('the base URL must use http or https');

  const samples = Number(values.samples);
  const timeout = Number(values.timeout);

  if (!Number.isInteger(samples) || samples < 1 || samples > 100)
    return usage('--samples is 1 to 100');
  if (!Number.isInteger(timeout) || timeout < 100) return usage('--timeout is at least 100 ms');

  const routes = values.route?.length ? values.route : DEFAULT_ROUTES;

  if (!routes.every((route) => route.startsWith('/') && !route.startsWith('//'))) {
    return usage('every --route starts with a single /');
  }

  if (!routes.includes('/')) routes.unshift('/');

  return {
    origin: url.origin,
    env: values.env,
    commit: values.commit,
    direct: values.direct,
    routes,
    samples,
    timeout,
  };
}

/** Sends GET and HEAD only: any other method is a bug of this script and stops it. */
function client({ origin, timeout }) {
  return async function request(method, path) {
    if (method !== 'GET' && method !== 'HEAD') throw new Error(`refusing to send ${method}`);

    let lastError;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(`${origin}${path}`, {
          method,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeout),
          headers: { 'user-agent': 'crm-deployed-site-check', accept: '*/*' },
        });
        const body = Buffer.from(await response.arrayBuffer());

        return { status: response.status, headers: response.headers, body };
      } catch (error) {
        lastError = error;
        await new Promise((done) => setTimeout(done, 500 * (attempt + 1)));
      }
    }

    return {
      status: 0,
      headers: new Headers(),
      body: Buffer.alloc(0),
      error: String(lastError?.cause ?? lastError),
    };
  };
}

const header = (response, name) => response.headers.get(name) ?? '';
const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const looksLikeHtml = (response) =>
  /text\/html/i.test(header(response, 'content-type')) ||
  /^\s*(<!doctype html|<html)/i.test(response.body.subarray(0, 200).toString('utf8'));
const maxAge = (value) => Number(/max-age=(\d+)/i.exec(value)?.[1] ?? NaN);
const revalidates = (value) => /no-cache|no-store|must-revalidate|max-age=0/i.test(value);
const MIME = [
  [/\.m?js$/, /(java|ecma)script/i],
  [/\.css$/, /text\/css/i],
  [/\.json$|\.webmanifest$/, /json/i],
  [/\.svg$/, /image\/svg\+xml/i],
  [/\.png$/, /image\/png/i],
  [/\.ico$/, /image\/(x-icon|vnd\.microsoft\.icon)/i],
  [/\.woff2$/, /woff2/i],
];

/** Same-origin files that a shell names in script, link and icon tags, without a query or fragment. */
export function referencedFiles(html, origin) {
  const files = new Set();
  const tags = html.matchAll(/<(script|link)\b[^>]*>/gi);

  for (const [tag, name] of tags) {
    const attribute = name.toLowerCase() === 'script' ? 'src' : 'href';
    // White space before the name: `data-src` is another attribute.
    const value = new RegExp(
      `\\s${attribute}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>"']+))`,
      'i'
    ).exec(tag);
    const reference = value?.[2] ?? value?.[3] ?? value?.[4];

    if (!reference || reference.startsWith('data:') || reference.startsWith('#')) continue;

    try {
      const url = new URL(reference, `${origin}/`);

      if (url.origin === origin) files.add(url.pathname);
    } catch {
      // A value that is no URL is skipped here; the browser skips it too.
    }
  }

  return [...files];
}

/**
 * A tag with this id, quoted or not: a minifier may drop the quotes (`<div id=root>`).
 * An unquoted value ends at white space or `>` only: `id=root/` is the id `root/`. `data-id` is no id.
 * With `global`, the pattern finds every such tag; with `tag`, only that element.
 */
function hasId(id, global = false, tag = '[a-z][a-z0-9]*') {
  return new RegExp(
    `<${tag}\\b[^>]*\\sid\\s*=\\s*(?:"${id}"|'${id}'|${id}(?=[\\s>]))[^>]*>`,
    global ? 'gi' : 'i'
  );
}

/** Why a document is not the app shell: no title, or not exactly one #root (a blank or wrong page). */
export function shellMarkerProblems(html) {
  const problems = [];
  const titles = [...html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi)].map((match) =>
    match[1].trim()
  );
  const roots = [...html.matchAll(hasId('root', true))].length;

  if (titles.length !== 1 || titles[0] !== TITLE) {
    problems.push(
      `the title is ${titles.length ? `"${titles.join('", "')}"` : 'missing'}, expected "${TITLE}"`
    );
  }
  if (roots !== 1) problems.push(`the document has ${roots} #root element(s), expected exactly 1`);

  return problems;
}

/**
 * One line of output for one message. The messages quote the site, and a line that starts with `::`
 * is a command for the runner of GitHub Actions, so a line break is printed as an escape.
 */
const oneLine = (message) => String(message).replace(/\r/g, '\\r').replace(/\n/g, '\\n');

export async function run(options, writeLine = console.log) {
  const write = (message) => writeLine(oneLine(message));
  const request = client(options);
  const policy = loadPolicy(resolve(root, 'config/security-headers.json'));
  const baseline = baselineHeaders(policy);
  const failures = [];

  const ok = (message) => write(`ok   ${message}`);
  const fail = (message) => {
    failures.push(message);
    write(`FAIL ${message}`);
  };
  const expect = (condition, passed, problem) => (condition ? ok(passed) : fail(problem));

  // 1. The version: one commit, the expected one, and not an answer that Cloudflare kept.
  const sample = async (count = options.samples) => {
    const commits = new Set();
    let bad = 0;

    for (let index = 0; index < count; index += 1) {
      const response = await request('GET', '/version.json');
      let commit;

      try {
        commit = JSON.parse(response.body.toString('utf8')).commit;
      } catch {
        commit = undefined;
      }

      const sound =
        response.status === 200 &&
        /json/i.test(header(response, 'content-type')) &&
        /no-store/i.test(header(response, 'cache-control')) &&
        !/HIT/i.test(header(response, 'cf-cache-status')) &&
        /^[0-9a-f]{40}$/.test(commit ?? '');

      if (!sound) {
        bad += 1;
        if (bad === 1) {
          fail(
            `/version.json: expected 200, JSON with a 40-character commit and no-store, got ${response.status || response.error} ` +
              `cache-control "${header(response, 'cache-control')}" cf-cache-status "${header(response, 'cf-cache-status')}"`
          );
        }
      } else {
        commits.add(commit);
      }
    }

    return { commits, bad };
  };

  let first = await sample();

  if (first.bad > 0) return finish(failures, write);

  ok(`/version.json answered ${options.samples} times with no-store`);

  // A given commit that did not answer may still be the canary at a small weight. Ask more often
  // before calling it a wrong release: if it answers now, two versions are serving and the run is void.
  if (options.commit && first.commits.size === 1 && !first.commits.has(options.commit)) {
    const more = await sample(Math.max(30, options.samples * 3));

    if (more.bad === 0) {
      first = { commits: new Set([...first.commits, ...more.commits]), bad: 0 };
    } else {
      first = more;
    }
  }

  if (first.bad > 0) return finish(failures, write);

  if (first.commits.size > 1) {
    return void_(
      write,
      `two commits answered (${[...first.commits].join(', ')}): a rollout is running`
    );
  }

  const [served] = first.commits;

  if (options.commit) {
    if (served !== options.commit) {
      fail(
        `/version.json names ${served}, expected ${options.commit}. If a canary of that commit is running, ask again when the rollout ends or use --direct.`
      );
      return finish(failures, write);
    }
    ok(`/version.json names the expected commit ${served.slice(0, 12)}`);
  } else {
    ok(`/version.json names ${served.slice(0, 12)} (no commit given to compare)`);
  }

  // 2. The runtime config, which the policy of every page is checked against.
  const configGet = await request('GET', '/runtime-config.js');
  const configHead = await request('HEAD', '/runtime-config.js');
  const script = configGet.body.toString('utf8');
  const parsed = parseRuntimeConfigScript(script);

  expect(
    configGet.status === 200,
    '/runtime-config.js answers 200',
    `/runtime-config.js: expected 200, got ${configGet.status || configGet.error}`
  );
  expect(
    /(java|ecma)script/i.test(header(configGet, 'content-type')) && !looksLikeHtml(configGet),
    '/runtime-config.js is a script and not HTML',
    `/runtime-config.js: expected a JavaScript type, got "${header(configGet, 'content-type')}"`
  );
  expect(
    /no-store/i.test(header(configGet, 'cache-control')),
    '/runtime-config.js is no-store',
    `/runtime-config.js: expected no-store, got "${header(configGet, 'cache-control')}"`
  );
  expect(
    configHead.status === configGet.status && configHead.body.length === 0,
    'HEAD /runtime-config.js agrees with GET and has no body',
    `HEAD /runtime-config.js: status ${configHead.status} against ${configGet.status}, body ${configHead.body.length} bytes`
  );

  for (const problem of parsed.problems) fail(`/runtime-config.js: ${problem}`);

  const config = parsed.config;

  if (config) {
    const problems = runtimeConfigProblems(config, ZONES[options.env]);

    for (const problem of problems) fail(`/runtime-config.js: ${problem}`);
    if (problems.length === 0)
      ok(`runtime config is valid for ${options.env}: ${Object.keys(config.flags).length} flag(s)`);
  }

  // 3. The shell, on every route.
  const shell = await request('GET', '/');
  const shellHash = sha(shell.body);
  const html = shell.body.toString('utf8');

  for (const route of options.routes) {
    const response = route === '/' ? shell : await request('GET', route);
    const problems = [];

    if (response.status !== 200)
      problems.push(`expected 200, got ${response.status || response.error}`);
    if (!/text\/html/i.test(header(response, 'content-type')))
      problems.push(`type "${header(response, 'content-type')}" is not HTML`);
    if (sha(response.body) !== shellHash) problems.push('the document differs from the shell of /');
    problems.push(...shellMarkerProblems(response.body.toString('utf8')));
    if (!revalidates(header(response, 'cache-control')))
      problems.push(
        `cache-control "${header(response, 'cache-control')}" lets it be reused unchecked`
      );

    if (!options.direct && response.status === 200)
      problems.push(...routeHeaderProblems(response, baseline, policy, config, options.env));

    expect(problems.length === 0, `${route} answers the shell`, `${route}: ${problems.join('; ')}`);
  }

  // An address that no route knows: the shell again, but with status 404, so that no crawler keeps
  // it. Its size may differ from the shell of /, so the documents are not compared byte for byte.
  const unknownPath = `${UNKNOWN_ROUTE}-${randomBytes(4).toString('hex')}`;
  const unknown = await request('GET', unknownPath);
  const unknownHead = await request('HEAD', unknownPath);
  const unknownProblems = [];

  if (unknown.status !== 404)
    unknownProblems.push(`expected 404, got ${unknown.status || unknown.error}`);
  if (!/text\/html/i.test(header(unknown, 'content-type')))
    unknownProblems.push(`type "${header(unknown, 'content-type')}" is not HTML`);
  if (!revalidates(header(unknown, 'cache-control')))
    unknownProblems.push(
      `cache-control "${header(unknown, 'cache-control')}" lets it be reused unchecked`
    );
  unknownProblems.push(...shellMarkerProblems(unknown.body.toString('utf8')));
  if (!hasId('app-runtime-config').test(unknown.body.toString('utf8'))) {
    unknownProblems.push('no #app-runtime-config block');
  }
  if (!options.direct)
    unknownProblems.push(...routeHeaderProblems(unknown, baseline, policy, config, options.env));
  if (unknownHead.status !== 404 || unknownHead.body.length !== 0) {
    unknownProblems.push(
      `HEAD answers ${unknownHead.status || unknownHead.error} with ${unknownHead.body.length} bytes`
    );
  }

  expect(
    unknownProblems.length === 0,
    `${UNKNOWN_ROUTE}-<random> answers 404 with the shell`,
    `${UNKNOWN_ROUTE}-<random>: ${unknownProblems.join('; ')}`
  );

  const head = await request('HEAD', '/');

  expect(
    head.status === 200 &&
      head.body.length === 0 &&
      header(head, 'content-type') === header(shell, 'content-type'),
    'HEAD / agrees with GET and has no body',
    `HEAD /: status ${head.status || head.error}, ${head.body.length} bytes, type "${header(head, 'content-type')}"`
  );

  const configTag = hasId('app-runtime-config', true, 'script').exec(html);
  const files = referencedFiles(html, options.origin);
  const scriptOrder = files.filter((file) => /\.m?js$/.test(file));

  expect(
    Boolean(configTag),
    'the shell holds the #app-runtime-config block',
    'the shell has no #app-runtime-config block: the runtime config has nowhere to go'
  );
  expect(
    files.includes('/runtime-config.js'),
    'the shell loads /runtime-config.js',
    'the shell does not load /runtime-config.js: the mounted config would never be read'
  );
  expect(
    scriptOrder.indexOf('/runtime-config.js') !== -1 &&
      scriptOrder.indexOf('/runtime-config.js') <
        scriptOrder.findIndex((file) => file.startsWith('/static/')),
    'the config script comes before the bundle',
    'the config script must come before the first script under /static/'
  );
  expect(
    !/localhost|127\.0\.0\.1/i.test(html),
    'the shell names no local address',
    'the shell names a local address'
  );

  // 4. Every file that the shell names.
  const statics = files.filter((file) => file.startsWith('/static/'));

  expect(
    statics.some((file) => /\.m?js$/.test(file)),
    `the shell names ${statics.length} file(s) under /static/`,
    'the shell names no script under /static/'
  );

  for (const file of files) {
    if (file === '/runtime-config.js') continue;

    const response = await request('GET', file);
    const headResponse = await request('HEAD', file);
    const problems = [];
    const expected = MIME.find(([pattern]) => pattern.test(file))?.[1];

    if (response.status !== 200)
      problems.push(`expected 200, got ${response.status || response.error}`);
    if (response.status === 200 && response.body.length === 0) problems.push('empty body');
    if (looksLikeHtml(response))
      problems.push('the answer is HTML (the fallback shell, not the file)');
    if (expected && !expected.test(header(response, 'content-type')))
      problems.push(`type "${header(response, 'content-type')}"`);
    if (!options.direct && header(response, 'x-content-type-options').toLowerCase() !== 'nosniff') {
      problems.push('no x-content-type-options: nosniff');
    }

    if (file.startsWith('/static/')) {
      const cacheControl = header(response, 'cache-control');

      if (!/immutable/i.test(cacheControl) || !(maxAge(cacheControl) >= 31536000)) {
        problems.push(`cache-control "${cacheControl}" is not immutable for a year`);
      }
    }

    if (headResponse.status !== response.status || headResponse.body.length !== 0) {
      problems.push(
        `HEAD answers ${headResponse.status || headResponse.error} with ${headResponse.body.length} bytes`
      );
    }

    expect(problems.length === 0, `${file} answers`, `${file}: ${problems.join('; ')}`);
  }

  // 5. A missing file must be a 404 that nobody keeps.
  const token = randomBytes(6).toString('hex');

  for (const missing of [`/static/js/missing-${token}.js`, `/static/css/missing-${token}.css`]) {
    const answers = [await request('GET', missing), await request('GET', missing)];
    const problems = [];

    answers.forEach((response, index) => {
      const cacheControl = header(response, 'cache-control');
      const label = index === 0 ? 'first' : 'second';

      if (response.status !== 404)
        problems.push(`${label} answer is ${response.status || response.error}, not 404`);
      if (looksLikeHtml(response) && response.status === 200)
        problems.push(`${label} answer is the shell`);
      if (
        !/no-store|no-cache|max-age=0/i.test(cacheControl) ||
        /immutable|public/i.test(cacheControl) ||
        maxAge(cacheControl) > 0
      ) {
        problems.push(`${label} answer has cache-control "${cacheControl}", which may be stored`);
      }
      if (/HIT/i.test(header(response, 'cf-cache-status')))
        problems.push(`${label} answer came from the Cloudflare cache`);
    });

    const headMissing = await request('HEAD', missing);

    if (headMissing.status !== 404)
      problems.push(`HEAD answers ${headMissing.status || headMissing.error}, not 404`);

    expect(
      problems.length === 0,
      `${missing.replace(token, '<random>')} is a 404 that is not cached`,
      `${missing.replace(token, '<random>')}: ${problems.join('; ')}`
    );
  }

  // 6. Health.
  const health = await request('GET', '/health');
  const healthHead = await request('HEAD', '/health');

  expect(
    health.status === 200 && healthHead.status === 200,
    '/health answers 200 to GET and HEAD',
    `/health: GET ${health.status || health.error}, HEAD ${healthHead.status || healthHead.error}`
  );

  // The result stands only if the same version answered at the end.
  const last = await sample();
  const [lastCommit] = last.commits;

  if (last.bad > 0) return finish(failures, write);

  if (last.commits.size !== 1 || lastCommit !== served) {
    return void_(
      write,
      `the version changed during the run (${served.slice(0, 12)} then ${[...last.commits].map((c) => c.slice(0, 12)).join(', ') || 'no valid answer'})`
    );
  }

  ok('the same commit answered at the end of the run');

  return finish(failures, write, options.origin, options.routes.length, files.length);
}

/** The problems of the headers that the route sets on a page. */
function routeHeaderProblems(response, baseline, policy, config, env) {
  const problems = [];

  for (const [name, value] of baseline) {
    if (header(response, name) !== value)
      problems.push(`${name} is "${header(response, name)}", expected "${value}"`);
  }

  if (config)
    problems.push(...cspProblems(header(response, 'content-security-policy'), policy, config));

  const robots = header(response, 'x-robots-tag');

  if (env === 'test' && !/noindex/i.test(robots))
    problems.push('test must send X-Robots-Tag: noindex');
  if (env === 'prod' && robots) problems.push(`prod must not send X-Robots-Tag, got "${robots}"`);
  if (header(response, 'last-modified'))
    problems.push('Last-Modified must be removed, or a rolled-back page stays cached');

  return problems;
}

function void_(write, reason) {
  write(`VOID ${reason}.`);
  write(
    '     The public host sends each request to either version while a canary runs, so this run proves nothing.'
  );
  write(
    '     Run it again when the rollout has ended, or against the canary Service with --direct.'
  );

  return VOID;
}

function finish(failures, write, origin, routeCount, fileCount) {
  if (failures.length > 0) {
    write(`${failures.length} problem(s): do not serve this release`);

    return 1;
  }

  write(
    `PASS ${origin}: ${routeCount} routes and ${fileCount} files answer as the deployed site must`
  );

  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = parseOptions(process.argv.slice(2));

  try {
    process.exitCode = await run(options);
  } catch (error) {
    console.error(`check-deployed-site: ${oneLine(error.stack ?? error)}`);
    process.exitCode = 1;
  }
}
