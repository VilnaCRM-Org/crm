// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

interface Finding {
  readonly file: string;
  readonly key: string;
  readonly reason: string;
}

interface CheckRun {
  readonly status: number | null;
  readonly findings: readonly Finding[];
  readonly error: string | undefined;
}

type FixtureTree = Record<string, string>;
type Edit = (root: string) => void;

const repo = resolve(__dirname, '..', '..', '..');
const PACKER = join(repo, 'scripts/ci/pack-gate-policies.mjs');
const CHECKER = join(repo, 'scripts/ci/check-gate-copies.mjs');
const temporary: string[] = [];

const tempDir = (label: string): string => {
  const dir = mkdtempSync(join(tmpdir(), `gate-copies-${label}-`));
  temporary.push(dir);
  return dir;
};

afterAll(() => temporary.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const writeTree = (root: string, tree: FixtureTree): void =>
  Object.entries(tree).forEach(([file, text]) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  });

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const SHAPE = { module: { allowedFolders: ['lib', 'utils'] }, platform: { root: 'src/platform' } };
const SHAPE_WITHOUT_PLATFORM = { module: SHAPE.module };
const LOAD = {
  endpoints: {
    homepage: { smoke: { threshold: 300 } },
    signup: { smoke: { threshold: 500 } },
  },
};
const ESLINT = { 'src/a.ts': { rules: { 'no-eval': [2], eqeqeq: ['warn'] } } };

const FIXTURE: FixtureTree = {
  'package.json': json({ version: '1.2.3' }),
  'config/a.js': "module.exports = { rule: 'a' };\n",
  'config/module-shape.json': json(SHAPE),
  'config/gate-thresholds.manifest.json': json({
    files: [
      { path: '.jscpd.json', extract: 'jscpd' },
      { path: 'tsconfig.json', extract: 'tsconfig-strict-flags' },
      { path: 'tests/load/config.json.dist', extract: 'load-config-thresholds' },
    ],
  }),
  '.jscpd.json': json({ threshold: 0, minTokens: 70, minLines: 5, ignore: ['**/*.test.*'] }),
  'tsconfig.json': json({ compilerOptions: { strict: true, noImplicitOverride: true } }),
  'tests/load/config.json.dist': json(LOAD),
};

const DEFINITION = {
  name: 'fixture-gate-policies',
  copies: [{ path: 'config/a.js' }, { path: 'config/module-shape.json', form: 'module-shape' }],
  entryScopes: { 'tests/load/config.json.dist': 'app' },
  itemScopes: [
    { path: 'tests/load/config.json.dist', scope: 'crm', prefixes: ['endpoints.homepage.'] },
  ],
  consumers: {
    'platform-module': { skipScopes: ['crm', 'app'], platformBlock: 'required' },
    'user-module': { skipScopes: ['crm'], platformBlock: 'forbidden' },
  },
};

const node = (args: readonly string[]): ReturnType<typeof spawnSync> =>
  spawnSync(process.execPath, args, { cwd: repo, encoding: 'utf8' });

const fixturePack = ((): { root: string; pack: string; eslint: string } => {
  const root = tempDir('source');
  writeTree(root, FIXTURE);
  const definition = join(root, 'definition.json');
  const eslint = join(root, 'eslint.json');
  writeFileSync(definition, json(DEFINITION));
  writeFileSync(eslint, json(ESLINT));
  const pack = tempDir('pack');
  const packed = node(
    [PACKER, '--root', root, '--out', pack, '--definition', definition].concat([
      '--eslint-snapshot',
      eslint,
    ])
  );
  if (packed.status !== 0) throw new Error(String(packed.stderr));
  return { root, pack, eslint };
})();

const check = (
  root: string,
  consumer: string,
  options: { pack?: string; eslint?: string | null } = {}
): CheckRun => {
  const eslint = options.eslint === undefined ? fixturePack.eslint : options.eslint;
  const args = [CHECKER, '--pack', options.pack ?? fixturePack.pack, '--root', root];
  const run = node([
    ...args,
    '--consumer',
    consumer,
    ...(eslint ? ['--eslint-snapshot', eslint] : []),
  ]);
  const parsed = JSON.parse(String(run.stdout)) as { findings?: Finding[]; error?: string };
  return { status: run.status, findings: parsed.findings ?? [], error: parsed.error };
};

const consumerTree = (consumer: string, edit: Edit = () => undefined): string => {
  const root = tempDir(consumer);
  writeTree(root, FIXTURE);
  if (consumer === 'user-module')
    writeTree(root, { 'config/module-shape.json': json(SHAPE_WITHOUT_PLATFORM) });
  edit(root);
  return root;
};

const rewrite =
  (file: string, change: (value: Record<string, unknown>) => unknown): Edit =>
  (root) =>
    writeFileSync(
      join(root, file),
      json(change(JSON.parse(readFileSync(join(root, file), 'utf8'))))
    );

const eslintFile = (rules: Record<string, readonly unknown[]>): string => {
  const file = join(tempDir('eslint'), 'eslint.json');
  writeFileSync(file, json({ 'src/a.ts': { rules } }));
  return file;
};

describe('check-gate-copies over a fixture pack (#419, Story 2.24)', () => {
  it.each(['platform-module', 'user-module'])('passes an unmodified %s copy (AC 1)', (consumer) => {
    expect(check(consumerTree(consumer), consumer)).toEqual({
      status: 0,
      findings: [],
      error: undefined,
    });
  });

  it.each<[string, Edit, Finding]>([
    [
      'a changed byte',
      (root): void => writeFileSync(join(root, 'config/a.js'), "module.exports = { rule: 'b' };\n"),
      { file: 'config/a.js', key: '(whole file)', reason: 'copy drifted from the pack' },
    ],
    [
      'a stricter but different copy',
      (root): void =>
        writeFileSync(join(root, 'config/a.js'), "module.exports = { rule: 'a' };\n\n"),
      { file: 'config/a.js', key: '(whole file)', reason: 'copy drifted from the pack' },
    ],
    [
      'a deleted copy',
      (root): void => rmSync(join(root, 'config/a.js')),
      { file: 'config/a.js', key: '(whole file)', reason: 'copy missing' },
    ],
    [
      'a relaxed threshold',
      rewrite('.jscpd.json', (config) => ({ ...config, minTokens: 90 })),
      { file: '.jscpd.json', key: 'minTokens', reason: 'threshold weakened' },
    ],
    [
      'a grown exclusion set',
      rewrite('.jscpd.json', (config) => ({ ...config, ignore: ['**/*.test.*', 'src/**'] })),
      { file: '.jscpd.json', key: 'ignore src/**', reason: 'exclusion added' },
    ],
    [
      'a shrunk strictness set',
      rewrite('tsconfig.json', () => ({ compilerOptions: { strict: true } })),
      {
        file: 'tsconfig.json',
        key: 'compilerOptions.enabledStrictFlags noImplicitOverride',
        reason: 'guarded entry removed',
      },
    ],
  ])('fails %s, naming the file and key (AC 2)', (_label, edit, finding) => {
    const run = check(consumerTree('platform-module', edit), 'platform-module');

    expect(run.status).toBe(1);
    expect(run.findings).toEqual([finding]);
  });

  it('fails an ESLint rule resolved one severity lower (AC 2)', () => {
    const run = check(consumerTree('platform-module'), 'platform-module', {
      eslint: eslintFile({ 'no-eval': ['warn'], eqeqeq: ['warn'] }),
    });

    expect(run.findings).toEqual([
      { file: 'eslint.config.mjs', key: 'src/a.ts::no-eval', reason: 'threshold weakened' },
    ]);
  });

  it('passes a stricter (b) file: a lower ceiling and a rule raised to error (AC 3)', () => {
    const root = consumerTree(
      'platform-module',
      rewrite('.jscpd.json', (config) => ({ ...config, minTokens: 50, ignore: [] }))
    );

    expect(
      check(root, 'platform-module', { eslint: eslintFile({ 'no-eval': [2], eqeqeq: ['error'] }) })
    ).toEqual({ status: 0, findings: [], error: undefined });
  });

  const relaxEndpoint =
    (endpoint: string): Edit =>
    (root) =>
      rewrite('tests/load/config.json.dist', () => ({
        endpoints: { ...LOAD.endpoints, [endpoint]: { smoke: { threshold: 9000 } } },
      }))(root);

  it('passes a crm-scoped difference and skips app entries for platform-module (AC 5)', () => {
    expect(
      check(consumerTree('user-module', relaxEndpoint('homepage')), 'user-module').status
    ).toBe(0);
    expect(
      check(consumerTree('platform-module', relaxEndpoint('signup')), 'platform-module').status
    ).toBe(0);
  });

  it('fails the same difference on an unscoped key (AC 5)', () => {
    const run = check(consumerTree('user-module', relaxEndpoint('signup')), 'user-module');

    expect(run.findings).toEqual([
      {
        file: 'tests/load/config.json.dist',
        key: 'endpoints.signup.smoke.threshold',
        reason: 'threshold weakened',
      },
    ]);
  });

  it.each(['crm', 'nobody', ''])('fails closed on the unknown consumer "%s" (AC 5)', (consumer) => {
    const run = check(consumerTree('platform-module'), consumer);

    expect(run.status).toBe(1);
    expect(run.error).toMatch(
      /^unknown consumer ".*"; the pack names: platform-module, user-module$/
    );
  });

  it('passes a platform-module module shape that differs only in its platform block (AC 8)', () => {
    const root = consumerTree(
      'platform-module',
      rewrite('config/module-shape.json', () => ({ ...SHAPE, platform: { root: 'src' } }))
    );

    expect(check(root, 'platform-module').status).toBe(0);
  });

  it.each<[string, string, Edit, Finding]>([
    [
      'platform-module',
      'a differing key outside the platform block',
      rewrite('config/module-shape.json', () => ({
        ...SHAPE,
        module: { allowedFolders: ['lib'] },
      })),
      {
        file: 'config/module-shape.json',
        key: '(whole file)',
        reason: 'copy drifted from the pack',
      },
    ],
    [
      'platform-module',
      'no platform block',
      rewrite('config/module-shape.json', () => SHAPE_WITHOUT_PLATFORM),
      { file: 'config/module-shape.json', key: 'platform', reason: 'block missing' },
    ],
    [
      'user-module',
      'a platform block',
      rewrite('config/module-shape.json', () => SHAPE),
      { file: 'config/module-shape.json', key: 'platform', reason: 'block not allowed' },
    ],
  ])('fails a %s module shape with %s (AC 8)', (consumer, _label, edit, finding) => {
    const run = check(consumerTree(consumer, edit), consumer);

    expect(run.status).toBe(1);
    expect(run.findings).toEqual([finding]);
  });

  it('packs the module shape without its platform block and guards that (AC 8)', () => {
    const packed = JSON.parse(
      readFileSync(join(fixturePack.pack, 'config/module-shape.json'), 'utf8')
    ) as Record<string, unknown>;
    expect(packed).toEqual(SHAPE_WITHOUT_PLATFORM);

    const tampered = tempDir('tampered');
    cpSync(fixturePack.pack, tampered, { recursive: true });
    writeFileSync(join(tampered, 'config/module-shape.json'), json(SHAPE));
    const run = node([PACKER, '--verify', tampered]);

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(
      'the packed config/module-shape.json still holds a platform block'
    );
  });

  it('marks crm-scoped items and the consumer scopes in the pack manifest', () => {
    const manifest = JSON.parse(readFileSync(join(fixturePack.pack, 'pack-manifest.json'), 'utf8'));

    expect(manifest).toMatchObject({
      name: 'fixture-gate-policies',
      version: '1.2.3',
      consumers: DEFINITION.consumers,
      eslint: {
        samples: [
          {
            id: 'src/a.ts',
            scope: 'shared',
            paths: { 'platform-module': 'src/a.ts', 'user-module': 'src/a.ts' },
          },
        ],
        scopes: {
          numeric: { 'src/a.ts::no-eval': 'shared', 'src/a.ts::eqeqeq': 'shared' },
          items: {},
        },
      },
    });
    expect(
      manifest.snapshots.map(({ path, scope }: { path: string; scope: string }) => [path, scope])
    ).toEqual([
      ['.jscpd.json', 'shared'],
      ['tsconfig.json', 'shared'],
      ['tests/load/config.json.dist', 'app'],
    ]);
    expect(manifest.snapshots[2].scopes).toEqual({
      numeric: { 'endpoints.homepage.smoke.threshold': 'crm' },
      items: {
        thresholdKeys: { 'endpoints.homepage.smoke.threshold': 'crm' },
        overrideKeys: {},
      },
    });
  });
});

describe('check-gate-copies over the crm pack (#419, Story 2.24)', () => {
  const crmPack = tempDir('crm-pack');

  beforeAll(() => {
    const packed = node([PACKER, '--root', repo, '--out', crmPack]);
    if (packed.status !== 0) throw new Error(String(packed.stderr));
  });

  const overlay = (): string => {
    const root = tempDir('user-module-overlay');
    readdirSync(repo)
      .filter((entry) => entry !== 'config')
      .forEach((entry) => symlinkSync(join(repo, entry), join(root, entry)));
    mkdirSync(join(root, 'config'));
    readdirSync(join(repo, 'config'))
      .filter((entry) => entry !== 'module-shape.json')
      .forEach((entry) => symlinkSync(join(repo, 'config', entry), join(root, 'config', entry)));
    cpSync(join(crmPack, 'config/module-shape.json'), join(root, 'config/module-shape.json'));
    return root;
  };

  it('passes crm itself as platform-module, with the resolved ESLint severities (AC 1)', () => {
    expect(check(repo, 'platform-module', { pack: crmPack, eslint: null })).toEqual({
      status: 0,
      findings: [],
      error: undefined,
    });
  });

  it('passes a user-module tree that holds the packed module shape (AC 1)', () => {
    expect(check(overlay(), 'user-module', { pack: crmPack, eslint: null })).toEqual({
      status: 0,
      findings: [],
      error: undefined,
    });
  });

  const PLATFORM_INPUTS = [
    'scripts/platform-module/overlay',
    'scripts/platform-module/patches',
    'scripts/platform-module/keep.list',
  ];

  const inputSize = (input: string): number => {
    const absolute = join(repo, input);
    if (!existsSync(absolute)) {
      return -1;
    }
    return statSync(absolute).isDirectory()
      ? readdirSync(absolute).length
      : statSync(absolute).size;
  };

  const platformTree = (): string => {
    expect(
      PLATFORM_INPUTS.filter((input) => inputSize(input) <= 0).map(
        (input) => `${input} is missing or empty`
      )
    ).toEqual([]);
    const root = tempDir('platform-module-tree');
    readFileSync(join(repo, 'scripts/platform-module/keep.list'), 'utf8')
      .split('\n')
      .filter((entry) => /^(?:\.|config\/|scripts\/ci\/|[^/]+$)/.test(entry))
      .filter((entry) => existsSync(join(repo, entry)) && !entry.endsWith('/'))
      .forEach((entry) => cpSync(join(repo, entry), join(root, entry), { recursive: true }));
    cpSync(
      join(repo, 'config/paint-path-bridge-rule.js'),
      join(root, 'config/paint-path-bridge-rule.js')
    );
    const materialize = spawnSync(
      'sh',
      [join(repo, 'scripts/platform-module/bootstrap.sh'), '--materialize-overlay', repo, root],
      { encoding: 'utf8' }
    );
    expect({ status: materialize.status, stderr: materialize.stderr }).toEqual({
      status: 0,
      stderr: '',
    });
    symlinkSync(join(repo, 'src/platform'), join(root, 'src'));
    symlinkSync(join(repo, 'node_modules'), join(root, 'node_modules'));
    return root;
  };

  it('scopes each ESLint sample and maps it to the path each consumer holds it at', () => {
    const manifest = JSON.parse(readFileSync(join(crmPack, 'pack-manifest.json'), 'utf8'));
    const byId = Object.fromEntries(
      manifest.eslint.samples.map((sample: { id: string }) => [sample.id, sample])
    );

    expect(byId['src/platform/lib/https-client/fetch-https-client.ts']).toEqual({
      id: 'src/platform/lib/https-client/fetch-https-client.ts',
      scope: 'shared',
      paths: {
        'platform-module': 'src/lib/https-client/fetch-https-client.ts',
        'user-module': 'src/platform/lib/https-client/fetch-https-client.ts',
      },
    });
    expect(byId['src/routes/route-composer.tsx'].scope).toBe('crm');
    expect(byId['tests/e2e/modules/back-to-main.spec.ts'].scope).toBe('app');
    expect(byId['src/modules/user/types/user/sign-in-dto.ts'].scope).toBe('app');
  });

  const PLATFORM_KIND_SAMPLES = [
    'src/platform/hooks/use-page-title.ts',
    'src/platform/components/ui-button/index.tsx',
    'src/platform/components/ui-button/ui-button.stories.tsx',
    'src/platform/types/https-client/https-client.ts',
    'src/platform/features/session/stores/session-store.ts',
    'src/platform/features/session/utils/session-expiry-handler.ts',
    'src/platform/features/session/transformers/access-token-expiry-parser.ts',
  ];

  const isError = (setting: unknown): boolean =>
    [2, 'error'].includes((Array.isArray(setting) ? setting[0] : setting) as number | string);

  it.each(PLATFORM_KIND_SAMPLES)(
    'fails platform-module when an ESLint rule on the moved kind %s is downgraded',
    (sample) => {
      const printed = spawnSync(
        process.execPath,
        [join(repo, 'scripts/ci/print-eslint-policy-config.mjs')],
        { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
      );
      const configs = JSON.parse(String(printed.stdout)) as Record<
        string,
        { rules: Record<string, unknown[]> }
      >;
      const sampled = configs[sample];
      if (sampled === undefined) throw new Error(`${sample} is not an ESLint sample`);
      const [rule, setting] =
        Object.entries(sampled.rules).find(([, value]) => isError(value)) ?? [];
      if (rule === undefined || setting === undefined) throw new Error(`${sample}: no error rule`);
      sampled.rules[rule] = ['warn', ...setting.slice(1)];
      const file = join(tempDir('eslint'), 'eslint.json');
      writeFileSync(file, json(configs));

      const run = check(platformTree(), 'platform-module', { pack: crmPack, eslint: file });

      expect(run.findings.filter(({ file }) => file === 'eslint.config.mjs')).toEqual([
        { file: 'eslint.config.mjs', key: `${sample}::${rule}`, reason: 'threshold weakened' },
      ]);
    }
  );

  it('checks a platform-module-shaped tree against the crm pack, no false ESLint finding', () => {
    const run = check(platformTree(), 'platform-module', { pack: crmPack, eslint: null });

    expect(run.error).toBeUndefined();
    expect(run.findings.filter(({ file }) => file === 'eslint.config.mjs')).toEqual([]);
  });

  it('lists each platform-bound tooling test with its platform-module counterpart (AC 7)', () => {
    const bound = JSON.parse(
      readFileSync(join(repo, 'tests/unit/tooling/platform-bound-paths.json'), 'utf8')
    ) as Record<string, string[]>;
    const manifest = JSON.parse(readFileSync(join(crmPack, 'pack-manifest.json'), 'utf8'));

    expect(Object.keys(bound).sort()).toEqual([
      'auth-runtime-deps',
      'di-collaborator-gate',
      'paint-path-graph',
      'runtime-config-contract',
      'security-instrumentation',
      'state-architecture-contract',
      'storybook-provider-story-isolation',
      'storybook-story-coverage',
    ]);
    expect(bound['di-collaborator-gate']).toContain('src/platform/package.json');
    expect(manifest.platformBoundTests).toEqual(
      Object.entries(bound).map(([name, paths]) => ({
        test: `tests/unit/tooling/${name}.test.ts`,
        paths,
        platformModule: {
          test: `tests/unit/tooling/${name}.test.ts`,
          paths: paths.map((file) =>
            file === 'src/platform/package.json'
              ? 'package.json'
              : file.replace(/^src\/platform\//, 'src/')
          ),
        },
      }))
    );
  });
});
