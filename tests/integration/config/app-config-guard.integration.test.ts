import '../setup';

import fs from 'fs';
import path from 'path';

import appConfigGuard from '@/config/runtime/app-config-guard';
import { APP_CONFIG_ELEMENT_ID } from '@/config/runtime/app-config-source';

const { requiredRuntimeConfig } = JSON.parse(
  fs.readFileSync(path.resolve('config/serving-policy.json'), 'utf8')
) as { requiredRuntimeConfig: string[] };

// jsdom runs an inline script when it is attached. The text is the one assignment that the chart
// generates for /runtime-config.js: the JSON of the block as a JavaScript string.
const runMountedScript = (values: Record<string, unknown>): void => {
  const json = JSON.stringify({ ...values, flags: {} });
  const script = document.createElement('script');

  script.textContent =
    `document.getElementById(${JSON.stringify(APP_CONFIG_ELEMENT_ID)}).textContent = ` +
    `${JSON.stringify(json)};`;
  document.head.appendChild(script);
  script.remove();
};

describe('runtime configuration guard Integration', () => {
  const addresses = Object.fromEntries(
    requiredRuntimeConfig.map((key) => [key, `https://api.vilnacrm.example/${key}`])
  );

  beforeEach(() => {
    const block = document.createElement('script');

    block.id = APP_CONFIG_ELEMENT_ID;
    block.type = 'application/json';
    block.dataset.required = requiredRuntimeConfig.join(' ');
    block.textContent = '{ "flags": {} }';
    document.head.appendChild(block);
  });

  afterEach(() => {
    document.getElementById(APP_CONFIG_ELEMENT_ID)?.remove();
  });

  it('refuses the shell of the cluster image until the mounted script ran', () => {
    expect(() => appConfigGuard.assertComplete()).toThrow(
      `has no valid address for: ${requiredRuntimeConfig.join(', ')}.`
    );

    runMountedScript(addresses);

    expect(() => appConfigGuard.assertComplete()).not.toThrow();
  });

  it('requires nothing when the page has no configuration block', () => {
    document.getElementById(APP_CONFIG_ELEMENT_ID)?.remove();

    expect(() => appConfigGuard.assertComplete()).not.toThrow();
  });

  it('requires nothing of a shell that is not from the cluster image', () => {
    delete document.getElementById(APP_CONFIG_ELEMENT_ID)?.dataset.required;

    expect(() => appConfigGuard.assertComplete()).not.toThrow();
  });
});
