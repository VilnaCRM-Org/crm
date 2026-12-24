/** /runtime-config.js, which the policy of every page is checked against. */
import { ZONES, parseRuntimeConfigScript, runtimeConfigProblems } from '../deployed-site.mjs';

import { cacheControl, contentType, isEmptyWith, looksLikeHtml, statusOf, text } from './http.mjs';

export async function checkRuntimeConfig({ request, report, options }) {
  const response = await request('GET', '/runtime-config.js');
  const head = await request('HEAD', '/runtime-config.js');
  const { config, problems } = parseRuntimeConfigScript(text(response));

  report.expect(
    response.status === 200,
    '/runtime-config.js answers 200',
    `/runtime-config.js: expected 200, got ${statusOf(response)}`
  );
  report.expect(
    /(java|ecma)script/i.test(contentType(response)) && !looksLikeHtml(response),
    '/runtime-config.js is a script and not HTML',
    `/runtime-config.js: expected a JavaScript type, got "${contentType(response)}"`
  );
  report.expect(
    /no-store/i.test(cacheControl(response)),
    '/runtime-config.js is no-store',
    `/runtime-config.js: expected no-store, got "${cacheControl(response)}"`
  );
  report.expect(
    isEmptyWith(head, response.status),
    'HEAD /runtime-config.js agrees with GET and has no body',
    `HEAD /runtime-config.js: status ${head.status} against ${response.status}, body ${head.body.length} bytes`
  );

  for (const problem of problems) report.fail(`/runtime-config.js: ${problem}`);
  if (!config) return config;

  const invalid = runtimeConfigProblems(config, ZONES[options.env]);

  for (const problem of invalid) report.fail(`/runtime-config.js: ${problem}`);
  if (invalid.length === 0) {
    report.ok(
      `runtime config is valid for ${options.env}: ${Object.keys(config.flags).length} flag(s)`
    );
  }

  return config;
}
