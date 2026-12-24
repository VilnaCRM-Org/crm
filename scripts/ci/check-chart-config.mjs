#!/usr/bin/env node
/**
 * scripts/ci/check-chart-config.mjs - proves that what deploy/chart renders for one environment
 * agrees with the rules of the app (S18.4): the runtime-config script holds exactly the values of
 * `runtimeConfig` and passes the same rules as the deployed check, the route carries the browser
 * security headers of config/security-headers.json and the Content-Security-Policy derived from
 * the same values, with no local address, and every flag is one the app declares.
 *
 * Usage: python3 -c '<yaml to json>' < render.yaml | node check-chart-config.mjs <test|prod>
 * stdin: {"docs": [<rendered objects>], "runtimeConfig": {<values of runtimeConfig>}}
 * Called by scripts/ci/test-chart.sh.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import {
  HOSTS,
  ZONES,
  baselineHeaders,
  cspProblems,
  expectedCsp,
  loadPolicy,
  parseRuntimeConfigScript,
  runtimeConfigProblems,
} from './deployed-site.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FLAG_SOURCE = resolve(root, 'src/config/runtime/types/feature-flag.ts');

/** The names in `export type FeatureFlag = 'a' | 'b';`, none for `never`. */
function declaredFlags(source) {
  const declaration = /export type FeatureFlag\s*=\s*([^;]*);/.exec(source);

  if (!declaration)
    throw new Error('src/config/runtime/types/feature-flag.ts declares no FeatureFlag');

  return [...declaration[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

/** What the browser gets from the route: the host, the policy, the baseline and the robots header. */
function routeProblems(route, { environment, policy, config, avatarOrigin }) {
  const set = route?.spec?.rules?.[0]?.filters?.[0]?.responseHeaderModifier?.set ?? [];
  const served = new Map(set.map(({ name, value }) => [name.toLowerCase(), value]));
  const csp = served.get('content-security-policy');
  const robots = served.get('x-robots-tag');
  const problems = [];

  if (JSON.stringify(route?.spec?.hostnames) !== JSON.stringify([HOSTS[environment]])) {
    problems.push(`the route must list ${HOSTS[environment]} only`);
  }

  problems.push(...cspProblems(csp, policy, config));

  if (csp !== expectedCsp(policy, config, avatarOrigin)) {
    problems.push('the policy is not the baseline widened by exactly the runtime origins');
  }

  for (const [name, value] of baselineHeaders(policy)) {
    if (served.get(name) !== value) problems.push(`the route must set ${name}: ${value}`);
  }

  if (environment === 'test' && robots !== 'noindex')
    problems.push('test must send X-Robots-Tag: noindex');
  if (environment === 'prod' && robots !== undefined)
    problems.push('prod must not send X-Robots-Tag');

  return problems;
}

function configProblems(config, environment, runtimeConfig) {
  const { apiBaseUrl, graphqlUrl, notificationEventsUrl, flags = {} } = runtimeConfig;
  const problems = runtimeConfigProblems(config, ZONES[environment]);

  return isDeepStrictEqual(config, { apiBaseUrl, graphqlUrl, notificationEventsUrl, flags })
    ? problems
    : [...problems, 'the script does not hold exactly the values of runtimeConfig'];
}

function check(environment, { docs, runtimeConfig }) {
  const policy = loadPolicy(resolve(root, 'config/security-headers.json'));
  const find = (kind) => docs.find((doc) => doc?.kind === kind && doc.metadata.name === 'crm');
  const script = find('ConfigMap')?.data?.RUNTIME_CONFIG_JS ?? '';
  const { config, problems } = parseRuntimeConfigScript(script);
  const known = declaredFlags(readFileSync(FLAG_SOURCE, 'utf8'));
  const { avatarOrigin, flags } = runtimeConfig;

  return [
    ...problems,
    ...(config ? configProblems(config, environment, runtimeConfig) : []),
    ...(config
      ? routeProblems(find('HTTPRoute'), { environment, policy, config, avatarOrigin })
      : []),
    ...Object.keys(flags ?? {})
      .filter((name) => !known.includes(name))
      .map((name) => `flag ${name} is not declared in feature-flag.ts`),
  ];
}

const environment = process.argv[2];

if (!Object.hasOwn(ZONES, environment)) {
  console.error('usage: check-chart-config.mjs <test|prod>   (JSON on stdin)');
  process.exit(2);
}

const problems = check(environment, JSON.parse(readFileSync(0, 'utf8')));

if (problems.length > 0) {
  for (const problem of problems) console.error(`check-chart-config: ${environment}: ${problem}`);
  process.exit(1);
}

console.log(`ok  ${environment} runtime config and policy agree with the app`);
