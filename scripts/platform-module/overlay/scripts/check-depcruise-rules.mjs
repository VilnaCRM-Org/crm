import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { cruise } from 'dependency-cruiser';

import { moduleRootCases } from './ci/depcruise-rule-fixtures.mjs';

const ROOT_CO_FIRES = {
  'no-lib-to-features': ['platform-shared-layers-no-feature-import'],
  'no-feature-internal-imports': ['platform-shared-layers-no-feature-import'],
  'no-store-to-feature-ui': [
    'no-feature-internal-imports',
    'platform-shared-layers-no-feature-import',
  ],
  'platform-shared-layers-no-feature-import': ['no-feature-internal-imports', 'no-lib-to-features'],
};

const valueImport = (specifier) =>
  `import subject from '${specifier}';\n\nexport default subject;\n`;
const typeImport = (specifier) =>
  `import type { Subject } from '${specifier}';\n\nexport type { Subject };\n`;

const edge = (from, specifier, to, body = valueImport) => ({
  [from]: body(specifier),
  [to]: body === typeImport ? "export type Subject = 'subject';\n" : "export default 'subject';\n",
});

const npmPackage = (name) => `${JSON.stringify({ name, version: '1.0.0', main: 'index.js' })}\n`;
const NPM_BODY = "module.exports = 'subject';\n";
const WRAPPER = 'node_modules/fx-wrapper';

const nestedCopy = (name) => ({
  [`${WRAPPER}/package.json`]: npmPackage('fx-wrapper'),
  [`${WRAPPER}/index.js`]: NPM_BODY,
  [`${WRAPPER}/node_modules/${name}/package.json`]: npmPackage(name),
  [`${WRAPPER}/node_modules/${name}/index.js`]: NPM_BODY,
  'src/lib/sample/reader.ts': valueImport(`fx-wrapper/node_modules/${name}`),
});

const cycle = (first, second) => ({
  [first]: valueImport(`./${path.basename(second, '.ts')}`),
  [second]: valueImport(`./${path.basename(first, '.ts')}`),
});

const relativeTo = (from, to) => {
  const specifier = path.posix.relative(path.posix.dirname(from), to).replace(/[.]tsx?$/, '');
  return specifier.startsWith('.') ? specifier : `./${specifier}`;
};

const link = (from, to, body = valueImport) => edge(from, relativeTo(from, to), to, body);

const SHARED_UI_SOURCES = [
  'lib/reliability',
  'lib/locale-catalog',
  'lib/routing',
  'lib/theme',
  'lib/di',
  'utils/live-region',
  'hooks',
  'components/sample',
  'features/sample/hooks',
];

const sharedUiCase = (source) => ({
  label: source,
  mustFail: link(`src/${source}/use-sample.ts`, 'src/lib/https-client/sample-client.ts'),
  corrected: link(`src/${source}/use-sample.ts`, 'src/lib/https-client/http-error.ts'),
});

const SERVICE_AREAS = [
  'https-client',
  'resilience',
  'error-handling',
  'error-reporting',
  'security-events',
  'locale-formatter',
  'observability',
];

const SERVICE_FOLDERS = [
  ...SERVICE_AREAS.flatMap((area) => [`lib/${area}`, `types/${area}`]),
  'utils/error-parsing',
  'types/error-parsing',
];

const INJECTABLE_TARGETS = [
  ...SERVICE_FOLDERS.map((folder) => [folder, `src/${folder}/sample-reporter.ts`]),
  ['factory', 'src/lib/sample/sample-factory.ts'],
  ['mapper', 'src/lib/sample/sample-mapper.ts'],
  ['error handler', 'src/lib/sample/error-handler.ts'],
];

const injectableCase = ([label, target]) => ({
  label,
  alsoFires: label === 'lib/https-client' ? ['no-shared-ui-to-http-client'] : [],
  mustFail: link('src/components/sample/view.tsx', target),
  corrected: link('src/components/sample/view.tsx', target, typeImport),
});

export const BOUNDARY_CASES = {
  'no-circular': {
    mustFail: cycle('src/lib/sample/first.ts', 'src/lib/sample/second.ts'),
    corrected: edge('src/lib/sample/first.ts', './second', 'src/lib/sample/second.ts'),
  },
  'no-orphans': {
    mustFail: { 'src/lib/sample/unused.ts': "export default 'subject';\n" },
    corrected: edge('src/lib/sample/reader.ts', './unused', 'src/lib/sample/unused.ts'),
  },
  'no-shared-ui-to-http-client': SHARED_UI_SOURCES.map(sharedUiCase),
  'components-no-direct-injectable-import': INJECTABLE_TARGETS.map(injectableCase),
  'type-files-imported-as-type-only': {
    mustFail: edge('src/lib/sample/reader.ts', './types', 'src/lib/sample/types.ts'),
    corrected: edge('src/lib/sample/reader.ts', './types', 'src/lib/sample/types.ts', typeImport),
  },
  'type-files-no-runtime-imports': {
    mustFail: edge('src/lib/sample/types.ts', './value', 'src/lib/sample/value.ts'),
    corrected: edge('src/lib/sample/types.ts', './value', 'src/lib/sample/value.ts', typeImport),
  },
  'platform-is-leaf': [
    {
      label: 'repository file',
      mustFail: edge('src/lib/sample/reader.ts', '../../../tests/helper', 'tests/helper.ts'),
      corrected: edge('src/lib/sample/reader.ts', './helper', 'src/lib/sample/helper.ts'),
    },
    {
      label: 'nested @apollo/client copy',
      mustFail: nestedCopy('@apollo/client'),
      corrected: nestedCopy('fx-inner'),
    },
  ],
  'platform-declared-entries-only': {
    mustFail: edge(
      '.storybook/preview.ts',
      '../src/lib/sample/internal',
      'src/lib/sample/internal.ts'
    ),
    corrected: edge(
      '.storybook/preview.ts',
      '../src/lib/api-errors/index',
      'src/lib/api-errors/index.ts'
    ),
  },
  'no-paint-path-import-di-bridge': {
    mustFail: edge(
      'src/components/sample/index.ts',
      '../../hooks/use-service',
      'src/hooks/use-service.ts'
    ),
    corrected: edge(
      'src/components/sample/index.ts',
      '../../utils/sample/y',
      'src/utils/sample/y.ts'
    ),
  },
  'injectable-classes-no-value-imports': {
    mustFail: edge('src/lib/https-client/reader.ts', './helper', 'src/lib/https-client/helper.ts'),
    corrected: edge(
      'src/lib/https-client/reader.ts',
      './helper',
      'src/lib/https-client/helper.ts',
      typeImport
    ),
  },
  'platform-shared-layers-no-feature-import': {
    mustFail: edge(
      'src/lib/routing/route-reader.ts',
      '../../features/session/utils/token',
      'src/features/session/utils/token.ts'
    ),
    corrected: edge(
      'src/features/session/hooks/use-token.ts',
      '../../../lib/routing/paths',
      'src/lib/routing/paths.ts'
    ),
  },
};

export class DepcruiseRuleGuard {
  constructor(root) {
    const require = createRequire(path.join(root, 'package.json'));
    this.config = require(path.join(root, '.dependency-cruiser.js'));
    this.shape = require(path.join(root, 'config', 'module-shape.json'));
  }

  cases() {
    const src = `${this.shape.platform.root}/`;
    const cases = {};
    this.shape.platform.testsRoots.forEach((root) =>
      Object.entries(moduleRootCases({ src, tests: `${root}/` })).forEach(([rule, pair]) =>
        this.addCase(cases, rule, { ...pair, label: root })
      )
    );
    Object.entries(BOUNDARY_CASES).forEach(([rule, pairs]) =>
      [pairs].flat().forEach((pair) => this.addCase(cases, rule, pair))
    );
    return cases;
  }

  addCase(cases, rule, pair) {
    const known = cases[rule] ?? [];
    const fixture = JSON.stringify([pair.mustFail, pair.corrected]);
    const seen = known.some(
      (other) => JSON.stringify([other.mustFail, other.corrected]) === fixture
    );
    cases[rule] = seen ? known : [...known, pair];
  }

  async fired(sandbox, files) {
    for (const [relative, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(sandbox, relative)), { recursive: true });
      writeFileSync(path.join(sandbox, relative), content);
    }
    const { tsConfig, ...options } = this.config.options;
    const roots = [...new Set(Object.keys(files).map((file) => file.split('/')[0]))];
    const result = await cruise(roots, {
      ...options,
      baseDir: sandbox,
      validate: true,
      ruleSet: { ...this.config, options },
      outputType: 'json',
    });
    const output = typeof result.output === 'string' ? JSON.parse(result.output) : result.output;
    return [...new Set(output.summary.violations.map((violation) => violation.rule.name))].sort();
  }

  coverageFindings(cases) {
    const rules = this.config.forbidden.map((rule) => rule.name);
    return [
      ...rules.filter((rule) => !(rule in cases)).map((rule) => `${rule}: no must-fail fixture`),
      ...Object.keys(cases)
        .filter((rule) => !rules.includes(rule))
        .map((rule) => `${rule}: a fixture for a rule the config does not hold`),
    ];
  }

  async pairFindings(sandbox, rule, pairs) {
    const findings = [];
    for (const [index, { mustFail, corrected, label, alsoFires = [] }] of pairs.entries()) {
      const name = pairs.length > 1 ? `${rule} (${label})` : rule;
      const expected = [rule, ...(ROOT_CO_FIRES[rule] ?? []), ...alsoFires].sort().join(', ');
      const fixture = path.join(sandbox, `${rule}-${index}`);
      const failing = (await this.fired(`${fixture}-fail`, mustFail)).join(', ');
      const passing = (await this.fired(`${fixture}-pass`, corrected)).join(', ');
      if (failing !== expected) findings.push(`${name}: must-fail fixture fired [${failing}]`);
      if (passing !== '') findings.push(`${name}: corrected fixture fired [${passing}]`);
    }
    return findings;
  }

  async findings() {
    const cases = this.cases();
    const findings = this.coverageFindings(cases);
    const sandbox = mkdtempSync(path.join(os.tmpdir(), 'platform-module-depcruise-'));
    try {
      for (const [rule, pairs] of Object.entries(cases)) {
        findings.push(...(await this.pairFindings(sandbox, rule, pairs)));
      }
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
    return findings;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const findings = await new DepcruiseRuleGuard(path.resolve(process.argv[2] ?? '.')).findings();
  findings.forEach((finding) => process.stderr.write(`check-depcruise-rules: ${finding}\n`));
  if (findings.length === 0) {
    process.stdout.write('check-depcruise-rules: every rule fires on its fixture and only there\n');
  }
  process.exitCode = findings.length > 0 ? 1 : 0;
}
