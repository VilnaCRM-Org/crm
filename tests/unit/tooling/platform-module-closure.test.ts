import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

type FileMap = Record<string, string>;

interface ClosureFinding {
  importer: string;
  line: number;
  specifier: string;
  reason: string;
}

interface ClosureResult {
  walked: number;
  vacuous: boolean;
  findings: ClosureFinding[];
}

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const keepListFile = path.join(repoRoot, 'scripts/platform-module/keep.list');
const SCRIPT = path.join(repoRoot, 'scripts/ci/platform-module-closure.mjs');

const runClosure = (root: string): ClosureResult & { status: number | null } => {
  const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
  return { ...(JSON.parse(run.stdout) as ClosureResult), status: run.status };
};
const IMPORTER = 'tests/unit/platform/lib/sample/sample.test.ts';

const KEEP_LIST_SUPPORT = [
  'tests/utils/assert-result.ts',
  'tests/utils/config-block.ts',
  'tests/utils/a11y/expect-no-a11y-violations.ts',
  'tests/utils/a11y/apply-a11y-exceptions.ts',
  'tests/utils/a11y/axe-config.ts',
  'tests/builders/seed.ts',
  'tests/builders/app-config.ts',
  'tests/builders/notification-draft.ts',
  'tests/jsdom-fetch-environment.cjs',
  'tests/__mocks__/svg-stub.ts',
  'tests/unit/utils/isolated-module.ts',
  'tests/unit/utils/contrast-ratio.ts',
  'tests/unit/utils/emotion-style-rules.ts',
  'tests/unit/utils/setup-bun-dom.ts',
  'tests/console-gate/',
  'scripts/ci/mutation-scope.mjs',
  'scripts/ci/import-specifier-classifier.mjs',
  '.nvmrc',
  'scripts/ci/mutation-related-tests.mjs',
  'config/typed-boundary-policy.js',
  'config/class-naming-policy.js',
  'config/di-collaborator-policy.js',
  'plopfile.ts',
  'scripts/ci/apply-platform-scaffold.ts',
  'scripts/templates/platform/',
  '.jscpd.json',
  '.prettierrc',
  '.storybook/main.ts',
  '.storybook/svg-url-loader.cjs',
  'commitlint.config.js',
  'config/gate-thresholds.manifest.json',
  'eslint.config.mjs',
  'stryker.config.mjs',
  'tests/mutation/setup.ts',
];

const BASE_FIXTURE: FileMap = {
  'src/platform/package.json': '{}',
  'src/platform/lib/sample/index.ts': 'export const sample = 1;\n',
  'src/platform/lib/sample/helper.ts':
    "import { sample } from './index';\nexport default sample;\n",
  'tests/builders/index.ts': "export * from './seed';\n",
  'tests/builders/seed.ts': 'export const seed = 1;\n',
  'tests/unit/utils/render-with-providers.tsx': 'export default 1;\n',
  'tests/i18n/test-i18n.ts': 'export default 1;\n',
  'scripts/platform-module/keep.list':
    'src/platform/\ntests/unit/platform/\ntests/integration/platform/\ntests/builders/seed.ts\n',
  'scripts/platform-module/overlay/package.json': JSON.stringify({
    devDependencies: { jest: '^30.5.2' },
    peerDependencies: { react: '19.3.1' },
  }),
  'scripts/platform-module/overlay/config/source-exports.json': JSON.stringify({
    './sample': './src/lib/sample/index.ts',
  }),
  'scripts/platform-module/overlay/.storybook/main.ts':
    "import path from 'node:path';\n" +
    "export const loader = path.resolve(import.meta.dirname, 'svg-url-loader.cjs');\n",
  'scripts/platform-module/overlay/.storybook/svg-url-loader.cjs': 'module.exports = {};\n',
};

const VALID_IMPORTS = [
  "import { sample } from '@vilnacrm/platform-module/sample';",
  "import { seed } from '@tests/builders/seed';",
  "import helper from '@/platform/lib/sample/helper';",
  "import { readFileSync } from 'node:fs';",
  "import { createElement } from 'react';",
  "import type { Config } from 'jest';",
  "jest.mock('@/platform/lib/sample/helper');",
].join('\n');

const REASONS: Record<string, string> = {
  local: 'resolves to no file in the tree, keep.list or the overlay',
  alias: 'is a crm-only alias',
  package: 'names no devDependency or peerDependency of the overlay package.json',
  key: 'names no key of config/source-exports.json',
  unresolved: 'builds a path from a segment the walk cannot resolve statically',
};

const FORBIDDEN_IMPORTS: Record<string, string> = {
  '@tests/builders': 'local',
  '@tests/unit/utils/render-with-providers': 'local',
  '../../../../i18n/test-i18n': 'local',
  '@/routes/route-paths': 'alias',
  '@/config/dependency-injection-config': 'alias',
  '@/i18n/localization.json': 'alias',
  '@': 'alias',
  '@auth': 'alias',
  '@auth/stores': 'alias',
  '@notifications/components/notification-bell': 'alias',
  '@scripts/ci/mutation-scope.mjs': 'alias',
  '@stories/preview': 'alias',
  '@apollo/client': 'package',
  '@playwright/test': 'package',
  '@vilnacrm/platform-module/missing': 'key',
};

const writeTree = (files: FileMap): string => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-module-closure-'));
  Object.entries(files).forEach(([file, text]) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  });
  return root;
};

const validateTree = (files: FileMap): ClosureResult => {
  const root = writeTree(files);
  try {
    const { status, ...result } = runClosure(root);
    expect(status).toBe(result.vacuous || result.findings.length > 0 ? 1 : 0);
    return result;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

const withImport = (line: string): FileMap => ({
  ...BASE_FIXTURE,
  [IMPORTER]: `${line}\n`,
});

const keepList = (): string[] => {
  const lines = fs.readFileSync(keepListFile, 'utf-8').split('\n');
  return lines.at(-1) === '' ? lines.slice(0, -1) : lines;
};

const STORYBOOK_MAIN = 'scripts/platform-module/overlay/.storybook/main.ts';

describe('the platform-module closure walk', () => {
  it('keeps every import of the real tree, keep.list and overlay inside the closure', () => {
    const result = runClosure(repoRoot);

    expect(result.status).toBe(0);
    expect(result.vacuous).toBe(false);
    expect(result.walked).toBeGreaterThan(400);
    expect(result.findings).toEqual([]);
  });

  it('passes a fixture whose imports stay inside the tree, keep.list, overlay and peers', () => {
    expect(validateTree(withImport(VALID_IMPORTS))).toEqual({
      walked: 6,
      vacuous: false,
      findings: [],
    });
  });

  it.each(Object.entries(FORBIDDEN_IMPORTS))(
    'fails a moved test that imports %s',
    (specifier, kind) => {
      expect(validateTree(withImport(`import value from '${specifier}';`)).findings).toEqual([
        { importer: IMPORTER, line: 1, specifier, reason: REASONS[kind] },
      ]);
    }
  );

  it.each(['mts', 'cts', 'jsx', 'js', 'mjs', 'cjs', 'tsx'])(
    'fails a moved .%s test that imports a crm-only alias',
    (extension) => {
      const importer = IMPORTER.replace(/\.ts$/, `.${extension}`);
      const files = { ...BASE_FIXTURE, [importer]: "import paths from '@/routes/route-paths';\n" };

      expect(validateTree(files).findings).toEqual([
        { importer, line: 1, specifier: '@/routes/route-paths', reason: REASONS.alias },
      ]);
    }
  );

  it.each(['dontMock', 'setMock', 'createMockFromModule'])(
    'fails a moved test whose jest.%s names a crm-only alias',
    (method) => {
      expect(validateTree(withImport(`jest.${method}('@auth/stores');`)).findings).toEqual([
        { importer: IMPORTER, line: 1, specifier: '@auth/stores', reason: REASONS.alias },
      ]);
    }
  );

  it('resolves a multi-segment path.resolve from import.meta.dirname', () => {
    const files: FileMap = {
      ...BASE_FIXTURE,
      [STORYBOOK_MAIN]:
        "import path from 'node:path';\n" +
        "export const a = path.resolve(import.meta.dirname, 'loaders', 'svg-url-loader.cjs');\n" +
        "export const b = path.resolve(import.meta.dirname, '..', '.storybook', 'main.ts');\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: '.storybook/main.ts',
        line: 2,
        specifier: './loaders/svg-url-loader.cjs',
        reason: REASONS.local,
      },
    ]);
    files['scripts/platform-module/overlay/.storybook/loaders/svg-url-loader.cjs'] = '\n';
    expect(validateTree(files).findings).toEqual([]);
  });

  it.each([
    'path.resolve(import.meta.dirname, loader)',
    'path.resolve(import.meta.dirname, `loaders/${loader}.cjs`)',
    "path.resolve(import.meta.dirname, 'loaders', loader)",
  ])('fails a storybook config that resolves %s', (call) => {
    const files: FileMap = {
      ...BASE_FIXTURE,
      [STORYBOOK_MAIN]:
        "import path from 'node:path';\nconst loader = 'svg-url-loader';\n" +
        `export const resolved = ${call};\n`,
    };

    expect(validateTree(files).findings).toEqual([
      { importer: '.storybook/main.ts', line: 3, specifier: call, reason: REASONS.unresolved },
    ]);
  });

  it.each([
    ['loader.ts', 'export const load = (name: string) => import(name);', 'import(name)'],
    [
      'template.ts',
      'export const load = (name: string) => import(`./${name}`);',
      'import(`./${name}`)',
    ],
    ['loader.js', 'module.exports = (name) => require(name);', 'require(name)'],
  ])('fails a platform source %s whose import is computed', (file, text, specifier) => {
    const files: FileMap = { ...BASE_FIXTURE, [`src/platform/lib/sample/${file}`]: `${text}\n` };

    expect(validateTree(files).findings).toEqual([
      { importer: `src/lib/sample/${file}`, line: 1, specifier, reason: REASONS.unresolved },
    ]);
  });

  it('leaves a computed jest.mock in a moved test to the platform repository test run', () => {
    const files = withImport("const name = './helper';\njest.mock(name);");

    expect(validateTree(files).findings).toEqual([]);
  });

  it('resets a path.resolve from import.meta.dirname at an absolute segment', () => {
    const files: FileMap = {
      ...BASE_FIXTURE,
      [STORYBOOK_MAIN]:
        "import path from 'node:path';\n" +
        "export const a = path.resolve(import.meta.dirname, '/svg-url-loader.cjs');\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: '.storybook/main.ts',
        line: 2,
        specifier: '/svg-url-loader.cjs',
        reason: REASONS.local,
      },
    ]);
  });

  it('substitutes every * of a source-exports pattern target', () => {
    const files: FileMap = {
      ...BASE_FIXTURE,
      'src/platform/lib/sample/sample.ts': 'export default 1;\n',
      'scripts/platform-module/overlay/config/source-exports.json': JSON.stringify({
        './twin/*': './src/lib/*/*.ts',
      }),
      [IMPORTER]:
        "import found from '@vilnacrm/platform-module/twin/sample';\n" +
        "import lost from '@vilnacrm/platform-module/twin/missing';\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: IMPORTER,
        line: 2,
        specifier: '@vilnacrm/platform-module/twin/missing',
        reason: REASONS.local,
      },
    ]);
  });

  it('fails an overlay storybook config that loads a loader the overlay lacks', () => {
    const files = { ...BASE_FIXTURE };
    delete files['scripts/platform-module/overlay/.storybook/svg-url-loader.cjs'];

    expect(validateTree(files).findings).toEqual([
      {
        importer: '.storybook/main.ts',
        line: 2,
        specifier: './svg-url-loader.cjs',
        reason: 'resolves to no file in the tree, keep.list or the overlay',
      },
    ]);
  });

  it('fails a CommonJS require.resolve the overlay cannot satisfy', () => {
    const files = {
      ...BASE_FIXTURE,
      'scripts/platform-module/overlay/jest.mutation.config.ts':
        "export const env = require.resolve('./tests/missing-environment.cjs');\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: 'jest.mutation.config.ts',
        line: 1,
        specifier: './tests/missing-environment.cjs',
        reason: 'resolves to no file in the tree, keep.list or the overlay',
      },
    ]);
  });

  it('reads a bare require.resolve as a package the overlay must declare', () => {
    const files = {
      ...BASE_FIXTURE,
      'scripts/platform-module/overlay/jest.mutation.config.ts':
        "export const runner = require.resolve('jest');\n" +
        "export const lint = require.resolve('eslint');\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: 'jest.mutation.config.ts',
        line: 2,
        specifier: 'eslint',
        reason: REASONS.package,
      },
    ]);
  });

  it('reads a createRequire(...).resolve literal as the package it names', () => {
    const files = {
      ...BASE_FIXTURE,
      'scripts/platform-module/overlay/jest.mutation.config.ts':
        "export const runner = createRequire(import.meta.url).resolve('jest');\n" +
        "export const lint = createRequire(import.meta.url).resolve('eslint');\n",
    };

    expect(validateTree(files).findings).toEqual([
      {
        importer: 'jest.mutation.config.ts',
        line: 2,
        specifier: 'eslint',
        reason: REASONS.package,
      },
    ]);
  });

  it.each([
    'require.resolve(runner)',
    'require.resolve(`./tests/${runner}.cjs`)',
    'createRequire(import.meta.url).resolve(runner)',
    "require.resolve('./tests/missing-environment.cjs', { paths: [runner] })",
    "createRequire(import.meta.url).resolve('jest', { paths: [runner] })",
  ])('fails an overlay config that resolves %s', (call) => {
    const text = `const runner = 'jest';\nexport const env = ${call};\n`;
    const files = {
      ...BASE_FIXTURE,
      'scripts/platform-module/overlay/jest.mutation.config.ts': text,
    };

    expect(validateTree(files).findings).toEqual([
      { importer: 'jest.mutation.config.ts', line: 2, specifier: call, reason: REASONS.unresolved },
    ]);
  });

  it('reads an import named inside a string literal as data, never as an import', () => {
    expect(
      validateTree(withImport('export const rows = ["import { x } from \'@auth/stores\';"];'))
        .findings
    ).toEqual([]);
  });

  it('reads a patched config the way the bootstrap writes it, not the crm file it patches', () => {
    const keep = BASE_FIXTURE['scripts/platform-module/keep.list'] ?? '';
    const files: FileMap = {
      ...BASE_FIXTURE,
      'scripts/platform-module/keep.list': `${keep}lint.mjs\n`,
      'lint.mjs': "import playwright from 'eslint-plugin-playwright';\n",
      'scripts/platform-module/patches/lint.patch': [
        '--- a/lint.mjs',
        '+++ b/lint.mjs',
        '@@ -1 +1 @@',
        "-import playwright from 'eslint-plugin-playwright';",
        "+import jest from 'jest';",
        '',
      ].join('\n'),
    };

    expect(validateTree(files).findings).toEqual([]);
    delete files['scripts/platform-module/patches/lint.patch'];
    expect(validateTree(files).findings).toEqual([
      {
        importer: 'lint.mjs',
        line: 1,
        specifier: 'eslint-plugin-playwright',
        reason: 'names no devDependency or peerDependency of the overlay package.json',
      },
    ]);
  });

  it('fails a patch that no longer applies to the crm file it names', () => {
    const root = writeTree({
      ...BASE_FIXTURE,
      'lint.mjs': "import other from 'other';\n",
      'scripts/platform-module/patches/lint.patch':
        "--- a/lint.mjs\n+++ b/lint.mjs\n@@ -1 +1 @@\n-import a from 'a';\n+import b from 'b';\n",
    });
    try {
      const run = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });

      expect(run.status).not.toBe(0);
      expect(run.stderr).toContain('lint.patch does not apply to lint.mjs');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('fails an empty walk as vacuous', () => {
    expect(validateTree({})).toEqual({ walked: 0, vacuous: true, findings: [] });
  });
});

describe('the platform-module keep.list', () => {
  const entries = keepList();

  it('keeps the platform tree and its tests', () => {
    expect(entries.slice(0, 3)).toEqual([
      'src/platform/',
      'tests/unit/platform/',
      'tests/integration/platform/',
    ]);
  });

  it('keeps every support file the platform tests and the overlay configs need', () => {
    expect(entries).toEqual(expect.arrayContaining(KEEP_LIST_SUPPORT));
  });

  it('keeps the pre-move paths of the moved platform files', () => {
    expect(entries).toEqual(
      expect.arrayContaining([
        'src/modules/user/lib/api-errors/api-error.ts',
        'src/lib/notifications/use-notification-outlet-store.ts',
      ])
    );
  });

  it('lists no notifications-module path', () => {
    expect(entries.filter((entry) => /(?:modules|features)\/notifications/.test(entry))).toEqual(
      []
    );
  });

  it('lists no live crm file that the src/platform/ rename would overwrite', () => {
    const collisions = entries.filter(
      (entry) =>
        !entry.startsWith('src/platform/') &&
        entry.startsWith('src/') &&
        fs.existsSync(path.join(repoRoot, entry)) &&
        fs.existsSync(path.join(repoRoot, 'src/platform', entry.slice('src/'.length)))
    );

    expect(collisions).toEqual([]);
  });

  it('lists each entry once, with no comment or blank line', () => {
    expect(new Set(entries).size).toBe(entries.length);
    expect(
      entries.filter((entry) => entry === '' || entry.startsWith('#') || entry.trim() !== entry)
    ).toEqual([]);
  });
});
