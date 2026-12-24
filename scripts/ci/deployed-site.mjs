/**
 * scripts/ci/deployed-site.mjs - the rules that the deployed crm site must meet, shared by
 * scripts/ci/check-deployed-site.mjs (the live site) and scripts/ci/check-chart-config.mjs (what
 * deploy/chart renders), so the chart and the check can never disagree about them (S18.4, S18.8).
 *
 * No dependency: it runs with the bare node binary. Nothing here sends a request.
 */

import { readFileSync } from 'node:fs';

export const CONFIG_ELEMENT_ID = 'app-runtime-config';
export const URL_KEYS = ['apiBaseUrl', 'graphqlUrl', 'notificationEventsUrl'];
export const ZONES = { test: 'vilnacrmtest.com', prod: 'vilnacrm.com' };
export const HOSTS = { test: 'app.vilnacrmtest.com', prod: 'app.vilnacrm.com' };

const SCRIPT_FORM = new RegExp(
  `^document\\.getElementById\\("${CONFIG_ELEMENT_ID}"\\)\\.textContent = ("(?:[^"\\\\]|\\\\.)*");\\s*$`
);
const LOOPBACK_HOST = /^(localhost|.*\.localhost|127(\.\d{1,3}){3}|\[?::1\]?|\[::ffff:.*\])$/i;

/**
 * Reads the script that the chart generates. It accepts that one form only and never evaluates it:
 * the script is a single assignment of one JavaScript string that holds the JSON of the block.
 */
export function parseRuntimeConfigScript(text) {
  const match = SCRIPT_FORM.exec(text.trim());

  if (!match) {
    return {
      problems: [`not the generated script: it must set the text of #${CONFIG_ELEMENT_ID}`],
    };
  }

  try {
    const config = JSON.parse(JSON.parse(match[1]));

    // No config is returned for `null` or `0`, or the callers would skip the rules that need one.
    return isRecord(config)
      ? { config, problems: [] }
      : { problems: ['the runtime config is not an object'] };
  } catch (error) {
    return { problems: [`the script holds no valid JSON: ${error.message}`] };
  }
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The problems of one address, `[]` when it is an https address in the zone without credentials. */
export function addressProblems(name, value, zone) {
  if (typeof value !== 'string' || value === '') {
    return [`${name} is missing`];
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    return [`${name} is not an absolute URL: ${value}`];
  }

  const problems = [];

  if (url.protocol !== 'https:') problems.push(`${name} must use https: ${value}`);
  if (url.username || url.password) problems.push(`${name} must not carry credentials`);
  if (LOOPBACK_HOST.test(url.hostname)) problems.push(`${name} names a local address: ${value}`);
  if (zone && !url.hostname.endsWith(`.${zone}`)) {
    problems.push(`${name} must be a host of ${zone}: ${value}`);
  }

  return problems;
}

/** The problems of a parsed runtime config. `zone` is optional: without it only the shape is checked. */
export function runtimeConfigProblems(config, zone) {
  if (!isRecord(config)) return ['the runtime config is not an object'];

  const allowed = new Set([...URL_KEYS, 'flags']);
  const problems = Object.keys(config)
    .filter((key) => !allowed.has(key))
    .map((key) => `the runtime config has an unknown key: ${key}`);

  for (const key of URL_KEYS) problems.push(...addressProblems(key, config[key], zone));

  if (!isRecord(config.flags)) {
    problems.push('flags must be an object');
  } else {
    for (const [name, value] of Object.entries(config.flags)) {
      if (typeof value !== 'boolean') problems.push(`flag ${name} must be true or false`);
    }
  }

  return problems;
}

export function originOf(value) {
  const url = new URL(value);

  return `${url.protocol}//${url.host}`;
}

export function loadPolicy(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

/** `directive -> [sources]` of a Content-Security-Policy value; a repeated directive is a problem. */
export function parseCsp(value) {
  const directives = {};
  const repeated = [];

  for (const clause of value.split(';')) {
    const [rawName, ...sources] = clause.trim().split(/\s+/);
    const name = rawName.toLowerCase();

    if (!name) continue;
    if (Object.hasOwn(directives, name)) repeated.push(name);
    directives[name] = sources;
  }

  return { directives, repeated };
}

/**
 * The policy of one environment: the baseline of config/security-headers.json, `connect-src`
 * widened by the origins of the three addresses (in this order) and `img-src` by the origin of the
 * API and the avatar origin. It is what the old container start rendered with the runtime values,
 * without the build-time loopback entries.
 */
export function expectedCsp(policy, config, avatarOrigin) {
  const merge = (base, extra) => [...new Set([...base, ...extra])];
  const { directives } = policy.contentSecurityPolicy;
  const connect = URL_KEYS.map((key) => originOf(config[key]));
  const img = [originOf(config.apiBaseUrl), ...(avatarOrigin ? [originOf(avatarOrigin)] : [])];
  const all = {
    ...directives,
    'connect-src': merge(directives['connect-src'], connect),
    'img-src': merge(directives['img-src'], img),
  };

  return Object.entries(all)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ');
}

/** The browser security headers that the baseline requires, as `[name, value]` pairs. */
export function baselineHeaders(policy) {
  return [...policy.response.headers, ...policy.document.headers].map(({ key, value }) => [
    key.toLowerCase(),
    value,
  ]);
}

/**
 * The problems of a served Content-Security-Policy against the baseline and the runtime config.
 * The avatar origin is only in the policy, so `img-src` may carry origins beyond the API's, as long
 * as each is https and not local.
 */
export function cspProblems(value, policy, config) {
  if (!value) return ['no Content-Security-Policy'];

  const { directives, repeated } = parseCsp(value);
  const expected = parseCsp(expectedCsp(policy, config)).directives;
  const problems = repeated.map((name) => `the policy repeats ${name}`);

  for (const [name, sources] of Object.entries(expected)) {
    const served = directives[name];

    if (!served) {
      problems.push(`the policy has no ${name}`);
    } else if (name === 'img-src') {
      const missing = sources.filter((source) => !served.includes(source));
      const extra = served.filter((source) => !sources.includes(source));

      if (missing.length) problems.push(`img-src lacks ${missing.join(' ')}`);
      for (const source of extra) problems.push(...addressProblems('img-src', source));
    } else if (served.join(' ') !== sources.join(' ')) {
      problems.push(`${name} is "${served.join(' ')}", expected "${sources.join(' ')}"`);
    }
  }

  for (const name of Object.keys(directives)) {
    if (!(name in expected))
      problems.push(`the policy has a directive that the baseline lacks: ${name}`);
  }

  if (/localhost|127\.0\.0\.1|\[::1\]/i.test(value))
    problems.push('the policy names a local address');

  return problems;
}
