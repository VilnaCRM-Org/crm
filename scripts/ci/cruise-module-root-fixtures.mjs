import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cruise } from 'dependency-cruiser';

import { moduleRootCases } from './depcruise-rule-fixtures.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const config = require(path.join(repoRoot, '.dependency-cruiser.js'));
const moduleShape = require(path.join(repoRoot, 'config', 'module-shape.json'));
const { tsConfig, ...cruiseOptions } = config.options;
const ruleSet = { ...config, options: cruiseOptions };

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ROOT_PATTERN = new RegExp(
  '^(?:src/modules/[^/]+|tests/(?:e2e|integration|unit)/modules/[a-z0-9-]+|' +
    [moduleShape.platform.root, ...moduleShape.platform.testsRoots].map(escapeRegExp).join('|') +
    ')/'
);

const SCENARIOS = {
  'src/modules/': { src: 'src/modules/orders/', tests: 'tests/unit/modules/orders/' },
  'src/platform/': {
    src: `${moduleShape.platform.root}/`,
    tests: `${moduleShape.platform.testsRoots[0]}/`,
  },
  mismatched: { src: 'src/elsewhere/', tests: 'tests/unit/elsewhere/' },
};

const materialize = (baseDir, files) => {
  for (const [relativePath, content] of Object.entries(files)) {
    const absolute = path.join(baseDir, relativePath);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
};

const topDirectories = (files) => [...new Set(Object.keys(files).map((f) => f.split('/')[0]))];

const cruiseCase = async (baseDir, files) => {
  materialize(baseDir, files);
  const result = await cruise(topDirectories(files), {
    ...cruiseOptions,
    baseDir,
    validate: true,
    ruleSet,
    outputType: 'json',
  });
  const output = typeof result.output === 'string' ? JSON.parse(result.output) : result.output;
  return {
    fired: [...new Set(output.summary.violations.map((v) => v.rule.name))].sort(),
    rootModules: output.modules.filter((module) => ROOT_PATTERN.test(module.source)).length,
  };
};

const sandbox = mkdtempSync(path.join(os.tmpdir(), 'module-root-fixtures-'));
const report = {};
try {
  for (const [scenario, roots] of Object.entries(SCENARIOS)) {
    const results = {};
    for (const [rule, cases] of Object.entries(moduleRootCases(roots))) {
      for (const [kind, files] of Object.entries(cases)) {
        const name = `${rule}/${kind}`;
        results[name] = await cruiseCase(
          path.join(sandbox, scenario.replace(/\W/g, '_'), name.replace(/\W/g, '_')),
          files
        );
      }
    }
    report[scenario] = {
      vacuous: Object.values(results).every((result) => result.rootModules === 0),
      fired: Object.fromEntries(Object.entries(results).map(([name, r]) => [name, r.fired])),
    };
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
process.stdout.write(JSON.stringify(report));
