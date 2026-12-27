import { check } from 'k6';
import http from 'k6/http';

import ScenarioUtils from './utils/scenario-utils.js';

// The smoke on a deployed site (S18.7, S18.11; docs/serving.md). It sends GET only, about 50 of
// them, and measures the time to first byte per cache class. The floors are those of the homepage
// smoke in config.json.dist. A local config.json is not read, so it can neither lower them nor name
// another server: every request goes to the address that scripts/ci/deployed-suite.sh has checked.
const PAGES = ['/', '/sign-in', '/sign-up', '/password-recovery', '/forbidden'];
const SMOKE = 'run_smoke';
const SCRIPT = /\/static\/js\/[^"']+\.js/;
const CLASSES = ['page', 'file'];

const site = __ENV.LOAD_TARGET_URL;
if (!site) throw new Error('LOAD_TARGET_URL is not set: run scripts/ci/deployed-suite.sh');

const config = JSON.parse(open('config.json.dist'));
const scenarioUtils = new ScenarioUtils(
  { getConfig: () => config, shouldSkipScenario: (scenario) => scenario !== SMOKE },
  'homepage'
);
// k6 reports a tag apart only when it has a threshold, so each kind gets the one of all requests.
const FLOOR = [`p(99)<${config.endpoints.homepage.smoke.threshold}`];
const metricOf = (name, kind) => `${name}{kind:${kind}}`;
const floorsByKind = Object.fromEntries(
  CLASSES.flatMap((kind) => [
    [metricOf('http_req_waiting', kind), FLOOR],
    [metricOf('http_req_duration', kind), FLOOR],
  ])
);
const defaults = scenarioUtils.getOptions();
const params = {
  headers: { 'User-Agent': 'crm-deployed-load-smoke', 'Accept-Encoding': 'br, gzip' },
  // A redirect could lead to another server, so it is an answer like any other, and a wrong one.
  redirects: 0,
};

export const options = {
  ...defaults,
  thresholds: { ...floorsByKind, ...defaults.thresholds },
  // A deployed site has a real certificate.
  insecureSkipTLSVerify: false,
  summaryTrendStats: ['count', 'min', 'med', 'avg', 'p(95)', 'p(99)', 'max'],
};

export function setup() {
  const shell = http.get(`${site}/`, params);
  const script = SCRIPT.exec(shell.body)?.[0];

  if (!script)
    throw new Error(`the page names no script under /static/js/ (status ${shell.status})`);

  return { script };
}

export default function deployedSmoke({ script }) {
  const kind = CLASSES[__ITER % CLASSES.length];
  const path = kind === 'file' ? script : PAGES[(__VU + __ITER) % PAGES.length];
  const response = http.get(`${site}${path}`, { ...params, tags: { kind } });

  check(response, {
    [`a ${kind} is status 200`]: (res) => res.status === 200,
    [`a ${kind} has the cache class of its kind`]: (res) =>
      (kind === 'file' ? /immutable/ : /no-cache/).test(res.headers['Cache-Control']),
  });
}

const round = (value) => Math.round(value * 10) / 10;

function rowsOf(metrics) {
  return CLASSES.flatMap((kind) =>
    [
      ['time to first byte', metrics[metricOf('http_req_waiting', kind)]],
      ['whole request', metrics[metricOf('http_req_duration', kind)]],
    ]
      .filter(([, metric]) => metric)
      .map(([measure, { values }]) => ({
        kind,
        measure,
        requests: values.count,
        medianMs: round(values.med),
        p95Ms: round(values['p(95)']),
        maxMs: round(values.max),
      }))
  );
}

function failedThresholds(metrics) {
  return Object.entries(metrics).flatMap(([name, { thresholds = {} }]) =>
    Object.entries(thresholds)
      .filter(([, { ok }]) => !ok)
      .map(([rule]) => `FAIL ${name}: ${rule}`)
  );
}

export function handleSummary({ metrics }) {
  const rows = rowsOf(metrics);
  const requests = metrics.http_reqs.values.count;
  const lines = rows.map(
    ({ kind, measure, ...row }) =>
      `| ${[kind, measure, row.requests, row.medianMs, row.p95Ms, row.maxMs].join(' | ')} |`
  );
  const table = [
    `${site}: ${requests} GET, without the time to connect`,
    '| Cache class | Measure | Requests | Median ms | p95 ms | Max ms |',
    '| --- | --- | --- | --- | --- | --- |',
    ...lines,
    ...failedThresholds(metrics),
    '',
  ].join('\n');
  const summary = { site, requests, rows, failed: failedThresholds(metrics) };

  return {
    stdout: `\n${table}\n`,
    [`${__ENV.RESULTS_DIR}/summary.md`]: table,
    [`${__ENV.RESULTS_DIR}/summary.json`]: JSON.stringify(summary, null, 2),
  };
}
