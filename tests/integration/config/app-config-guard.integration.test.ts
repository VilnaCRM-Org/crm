import '../setup';

import fs from 'fs';
import path from 'path';

import appConfigGuard from '@/config/runtime/app-config-guard';
import { APP_CONFIG_ELEMENT_ID } from '@/config/runtime/app-config-source';

const { requiredRuntimeConfig } = JSON.parse(
  fs.readFileSync(path.resolve('config/serving-policy.json'), 'utf8')
) as { requiredRuntimeConfig: string[] };

// The form that the chart of the cluster generates for /runtime-config.js.
const runMountedScript = (values: Record<string, unknown>): void => {
  const block = document.getElementById(APP_CONFIG_ELEMENT_ID);

  if (block) block.textContent = JSON.stringify({ ...values, flags: {} });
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
