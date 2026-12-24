#!/usr/bin/env node
/**
 * scripts/generate-serve-config.js - render the `headers` block of serve.json and of
 * config/serve.harness.json from config/security-headers.json (issues #113, #417). The first is the
 * baseline of the deployable image and allows no loopback origin; the second is the baseline of the
 * test image and allows the mocks.
 *
 * Build-time API origins (the REACT_APP_* URLs RSBuild inlines into the bundle) are read from the
 * tracked .env.example only — never from the untracked local .env (issue #142) — so the
 * committed serve.json is the same on every machine and in CI. Runtime overrides
 * (APP_CONFIG_*) are appended by scripts/render-security-headers.js at container start.
 *
 * Usage:
 *   node scripts/generate-serve-config.js            # rewrite both files
 *   node scripts/generate-serve-config.js --check    # exit 1 when one of them is stale
 */

'use strict';

const fs = require('fs');
const path = require('path');

const dotenv = require('dotenv');
const { expand } = require('dotenv-expand');

const {
  HARNESS_PROFILE,
  PRODUCTION_PROFILE,
  loadPolicy,
  renderServeConfig,
} = require('./security-headers');

const projectRoot = path.resolve(__dirname, '..');
const SERVE_CONFIGS = [
  { file: 'serve.json', profile: PRODUCTION_PROFILE },
  { file: 'config/serve.harness.json', profile: HARNESS_PROFILE },
];
const DOTENV_PATH = path.join(projectRoot, '.env.example');

function readIfPresent(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function loadBuildEnv(dotenvPath = DOTENV_PATH) {
  const contents = readIfPresent(dotenvPath);

  if (contents === null) {
    return {};
  }

  return expand({ parsed: dotenv.parse(contents), processEnv: {} }).parsed || {};
}

function readExistingServeConfig(current) {
  return current === null ? {} : JSON.parse(current);
}

/** @param {import('./security-headers').HeaderProfile} [profile] */
function renderServeJson(policy, env, existing, profile = PRODUCTION_PROFILE) {
  return `${JSON.stringify(renderServeConfig(policy, env, { existing, profile }), null, 2)}\n`;
}

function processConfig({ file, profile }, { policy, env, check }) {
  const target = path.join(projectRoot, file);
  const current = readIfPresent(target);
  const rendered = renderServeJson(policy, env, readExistingServeConfig(current), profile);

  if (rendered === current) {
    process.stdout.write(`generate-serve-config: ${file} matches config/security-headers.json\n`);
    return true;
  }

  if (check) {
    process.stderr.write(
      `generate-serve-config: ${file} is stale relative to config/security-headers.json and ` +
        '.env.example; run `make security-headers-generate` and commit the result.\n'
    );
    return false;
  }

  fs.writeFileSync(target, rendered);
  process.stdout.write(`generate-serve-config: wrote ${file}\n`);
  return true;
}

function main(argv) {
  const context = {
    policy: loadPolicy(),
    env: loadBuildEnv(),
    check: argv.includes('--check'),
  };
  const results = SERVE_CONFIGS.map((config) => processConfig(config, context));

  return results.every(Boolean) ? 0 : 1;
}

module.exports = { loadBuildEnv, renderServeJson };

if (require.main === module) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    process.stderr.write(`generate-serve-config: ${error.message}\n`);
    process.exit(1);
  }
}
