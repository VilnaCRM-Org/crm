import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cruise } from 'dependency-cruiser';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const { PlatformBoundaryRuleBuilder, PLATFORM_CONSUMERS } = require(
  path.join(repoRoot, 'config', 'platform-boundary-rules.js')
);
const config = require(path.join(repoRoot, '.dependency-cruiser.js'));
const { tsConfig, ...cruiseOptions } = config.options;

const PORTABLE_RULES = ['platform-is-leaf', 'platform-declared-entries-only'];
const EXPORTS = { './di': './di/index.ts', './ui/*': './ui/*/index.ts' };

const leaf = (name) => `export const ${name.replace(/\W/g, '_')} = 1;\n`;
const reexport = (target) => `export * from '${target}';\n`;
const relative = (from, to) => {
  const spec = path.posix.relative(path.posix.dirname(from), to).replace(/\.ts$/, '');
  return spec.startsWith('.') ? spec : `./${spec}`;
};
const edge = (from, to) => ({
  [from]: reexport(relative(from, to)),
  [to]: leaf(path.basename(to)),
});

const casesFor = (root, consumer, outside) => ({
  'leaf/must-fail': edge(`${root}thing.ts`, outside),
  'leaf/corrected': edge(`${root}thing.ts`, `${root}other.ts`),
  'entries/must-fail': edge(consumer, `${root}di/types/registrar-source.ts`),
  'entries/corrected': {
    ...edge(consumer, `${root}di/index.ts`),
    ...edge(`${root}ui/ui-button/index.ts`, `${root}di/index.ts`),
  },
  'entries/wildcard-corrected': edge(consumer, `${root}ui/ui-button/index.ts`),
});

const SCENARIOS = {
  'src/platform/': {
    root: 'src/platform/',
    cases: casesFor('src/platform/', 'src/modules/user/thing.ts', 'src/routes/thing.ts'),
  },
  'src/': {
    root: 'src/',
    cases: casesFor('src/', '.storybook/preview.ts', '.storybook/decorators.ts'),
  },
  mismatched: {
    root: 'lib/platform/',
    cases: casesFor('src/platform/', 'src/modules/user/thing.ts', 'src/routes/thing.ts'),
  },
  'one-case-off-root': {
    root: 'src/platform/',
    cases: {
      ...casesFor('src/platform/', 'src/modules/user/thing.ts', 'src/routes/thing.ts'),
      'leaf/corrected': edge('src/routes/thing.ts', 'src/routes/other.ts'),
    },
  },
};

const materialize = (baseDir, files) => {
  for (const [relativePath, content] of Object.entries(files)) {
    const absolute = path.join(baseDir, relativePath);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content);
  }
};

const topDirectories = (files) => [...new Set(Object.keys(files).map((f) => f.split('/')[0]))];

const cruiseCase = async (baseDir, files, builder) => {
  materialize(baseDir, files);
  const forbidden = builder.rules().filter((rule) => PORTABLE_RULES.includes(rule.name));
  const result = await cruise(topDirectories(files), {
    ...cruiseOptions,
    baseDir,
    validate: true,
    ruleSet: { forbidden, options: cruiseOptions },
    outputType: 'json',
  });
  const output = typeof result.output === 'string' ? JSON.parse(result.output) : result.output;
  const rootPattern = new RegExp(builder.rootPattern());
  return {
    fired: [...new Set(output.summary.violations.map((v) => v.rule.name))].sort(),
    rootModules: output.modules.filter((module) => rootPattern.test(module.source)).length,
  };
};

const sandbox = mkdtempSync(path.join(os.tmpdir(), 'platform-boundary-roots-'));
const report = {};
try {
  for (const [scenario, { root, cases }] of Object.entries(SCENARIOS)) {
    const builder = new PlatformBoundaryRuleBuilder(root, EXPORTS, PLATFORM_CONSUMERS);
    const results = {};
    for (const [name, files] of Object.entries(cases)) {
      results[name] = await cruiseCase(
        path.join(sandbox, scenario.replace(/\W/g, '_'), name.replace(/\W/g, '_')),
        files,
        builder
      );
    }
    const vacuous = Object.values(results).some((result) => result.rootModules === 0);
    report[scenario] = {
      vacuous,
      fired: Object.fromEntries(Object.entries(results).map(([name, r]) => [name, r.fired])),
    };
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
process.stdout.write(JSON.stringify(report));
