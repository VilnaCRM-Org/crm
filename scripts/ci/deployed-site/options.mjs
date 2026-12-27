/** The command line of scripts/ci/check-deployed-site.mjs. */
import { parseArgs } from 'node:util';

import { ZONES } from '../deployed-site.mjs';

const DEFAULT_ROUTES = [
  '/',
  '/sign-in',
  '/sign-in/',
  '/sign-up',
  '/password-recovery',
  '/settings',
  '/boards',
];
const FULL_SHA = /^[0-9a-f]{40}$/;

function usage(message) {
  console.error(`check-deployed-site: ${message}`);
  console.error(
    'usage: check-deployed-site.mjs <base-url> --env <test|prod> [--commit <40-hex sha>] [--direct]\n' +
      '         [--previous <base-url>] [--route <path>]... [--samples <n>] [--timeout <ms>] [--http-port <n>]'
  );
  process.exit(2);
}

function parse(argv) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        env: { type: 'string' },
        commit: { type: 'string' },
        previous: { type: 'string' },
        direct: { type: 'boolean', default: false },
        route: { type: 'string', multiple: true },
        samples: { type: 'string', default: '10' },
        timeout: { type: 'string', default: '20000' },
        'http-port': { type: 'string', default: '80' },
      },
    });
  } catch (error) {
    return usage(error.message);
  }
}

const isWhole = (value, least, most = Infinity) =>
  Number.isInteger(value) && value >= least && value <= most;
const isSite = (value) =>
  URL.canParse(value) &&
  /^https?:$/.test(new URL(value).protocol) &&
  new URL(value).href === `${new URL(value).origin}/`;
const isPath = (route) => route.startsWith('/') && !route.startsWith('//');

export function parseOptions(argv) {
  const { values, positionals } = parse(argv);
  const { env, commit, direct, previous } = values;
  const [base] = positionals;
  const url = URL.canParse(base) ? new URL(base) : null;
  const samples = Number(values.samples);
  const timeout = Number(values.timeout);
  const httpPort = Number(values['http-port']);
  const routes = values.route?.length ? values.route : DEFAULT_ROUTES;

  // The first rule that is broken is named.
  const broken = [
    [positionals.length !== 1, 'exactly one base URL is required'],
    [!Object.hasOwn(ZONES, env ?? ''), '--env must be test or prod'],
    [!FULL_SHA.test(commit ?? '0'.repeat(40)), '--commit must be a 40-character lowercase SHA'],
    [url === null, `not an absolute URL: ${base}`],
    [!/^https?:$/.test(url?.protocol), 'the base URL must use http or https'],
    [
      previous !== undefined && !isSite(previous),
      '--previous must be the address of a site, without a path',
    ],
    [!isWhole(samples, 1, 100), '--samples is 1 to 100'],
    [!isWhole(timeout, 100), '--timeout is at least 100 ms'],
    [!isWhole(httpPort, 1, 65535), '--http-port is 1 to 65535'],
    [!routes.every(isPath), 'every --route starts with a single /'],
  ].find(([isBroken]) => isBroken);

  if (broken) usage(broken[1]);

  return {
    origin: url.origin,
    env,
    commit,
    direct,
    previous: previous && new URL(previous).origin,
    routes: routes.includes('/') ? routes : ['/', ...routes],
    samples,
    timeout,
    httpPort,
  };
}
