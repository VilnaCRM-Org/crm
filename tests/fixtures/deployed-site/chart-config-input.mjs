// Prints what scripts/ci/check-chart-config.mjs reads for a correct chart of one environment:
// the ConfigMap, the route and the values of runtimeConfig. Usage: node chart-config-input.mjs <test|prod>
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { baselineHeaders, expectedCsp } from '../../../scripts/ci/deployed-site.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const environment = process.argv[2];
const policy = JSON.parse(readFileSync(resolve(root, 'config/security-headers.json'), 'utf8'));
const zone = environment === 'prod' ? 'vilnacrm.com' : 'vilnacrmtest.com';
const runtimeConfig = {
  apiBaseUrl: `https://api.${zone}`,
  graphqlUrl: `https://api.${zone}/api/graphql`,
  notificationEventsUrl: `https://api.${zone}`,
  avatarOrigin: `https://cdn.${zone}`,
  flags: {},
};
const { avatarOrigin, ...config } = runtimeConfig;
const script = `document.getElementById("app-runtime-config").textContent = ${JSON.stringify(JSON.stringify(config))};`;
const set = [
  ...baselineHeaders(policy).map(([name, value]) => ({ name, value })),
  ...(environment === 'test' ? [{ name: 'X-Robots-Tag', value: 'noindex' }] : []),
  { name: 'content-security-policy', value: expectedCsp(policy, config, avatarOrigin) },
];

console.log(
  JSON.stringify({
    docs: [
      { kind: 'ConfigMap', metadata: { name: 'crm' }, data: { RUNTIME_CONFIG_JS: script } },
      {
        kind: 'HTTPRoute',
        metadata: { name: 'crm' },
        spec: {
          hostnames: [`app.${zone}`],
          rules: [{ filters: [{ responseHeaderModifier: { set } }] }],
        },
      },
    ],
    runtimeConfig,
  })
);
