import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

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

export const BOUNDARY_CASES = {
  'platform-is-leaf': {
    mustFail: edge('src/lib/sample/reader.ts', '../../../tests/helper', 'tests/helper.ts'),
    corrected: edge('src/lib/sample/reader.ts', './helper', 'src/lib/sample/helper.ts'),
  },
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
    const tests = `${this.shape.platform.testsRoots[0]}/`;
    return {
      ...moduleRootCases({ src: `${this.shape.platform.root}/`, tests }),
      ...BOUNDARY_CASES,
    };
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

  async findings() {
    const cases = this.cases();
    const findings = this.coverageFindings(cases);
    const sandbox = mkdtempSync(path.join(os.tmpdir(), 'platform-module-depcruise-'));
    try {
      for (const [rule, { mustFail, corrected }] of Object.entries(cases)) {
        const expected = [rule, ...(ROOT_CO_FIRES[rule] ?? [])].sort().join(', ');
        const failing = (await this.fired(path.join(sandbox, `${rule}-fail`), mustFail)).join(', ');
        const passing = (await this.fired(path.join(sandbox, `${rule}-pass`), corrected)).join(
          ', '
        );
        if (failing !== expected) findings.push(`${rule}: must-fail fixture fired [${failing}]`);
        if (passing !== '') findings.push(`${rule}: corrected fixture fired [${passing}]`);
      }
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
    return findings;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = await new DepcruiseRuleGuard(path.resolve(process.argv[2] ?? '.')).findings();
  findings.forEach((finding) => process.stderr.write(`check-depcruise-rules: ${finding}\n`));
  if (findings.length === 0) {
    process.stdout.write('check-depcruise-rules: every rule fires on its fixture and only there\n');
  }
  process.exitCode = findings.length > 0 ? 1 : 0;
}
