import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.join(__dirname, '..', '..', '..');
const CRUISE_SCRIPT = path.join(ROOT, 'scripts', 'ci', 'cruise-depcruise-fixtures.mjs');
const ROOTS_SCRIPT = path.join(ROOT, 'scripts', 'ci', 'cruise-platform-boundary-roots.mjs');
const MODULE_ROOTS_SCRIPT = path.join(ROOT, 'scripts', 'ci', 'cruise-module-root-fixtures.mjs');
const FIXTURES_FILE = path.join(ROOT, 'scripts', 'ci', 'depcruise-rule-fixtures.mjs');
const PAINT_RULE = 'no-paint-path-import-di-bridge';

const report = JSON.parse(
  execFileSync(process.execPath, [CRUISE_SCRIPT], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
) as {
  rules: { name: string; severity: string }[];
  fired: Record<string, string[]>;
  expected: Record<string, string[]>;
  variantFired: Record<string, string[]>;
  variantExpected: Record<string, string[]>;
  silentFired: Record<string, string[]>;
  alsoFires: Record<string, string[]>;
  variantAlsoFires: Record<string, string[]>;
};

const DOCUMENTED_SUBSET_OVERLAPS: Record<string, string[]> = {
  'no-composition-root-cross-module-imports': ['no-cross-module-imports'],
  'no-providers-import-feature-internals': ['no-module-internal-imports'],
  'no-components-import-feature-internals': [
    'no-components-import-modules',
    'no-module-internal-imports',
  ],
  'no-feature-direct-http-client': [
    'injectable-classes-no-value-imports',
    'platform-declared-entries-only',
  ],
  'no-feature-internal-imports': ['injectable-classes-no-value-imports'],
  'no-repositories-to-ui-hooks': ['injectable-classes-no-value-imports'],
  'no-shared-ui-to-http-client': ['platform-declared-entries-only'],
  'no-store-direct-http-client': [
    'injectable-classes-no-value-imports',
    'platform-declared-entries-only',
  ],
  'src-module-name-kebab-case': ['injectable-classes-no-value-imports'],
  'no-store-to-feature-ui': ['injectable-classes-no-value-imports', 'no-feature-internal-imports'],
  'platform-shared-layers-no-feature-import': ['no-feature-internal-imports', 'no-lib-to-features'],
};

const DOCUMENTED_VARIANT_OVERLAPS: Record<string, string[]> = {
  'no-components-import-feature-internals/platform-ui': [
    'no-components-import-modules',
    'no-module-internal-imports',
    'platform-is-leaf',
  ],
  'no-components-import-modules/platform-ui': ['platform-is-leaf'],
  'no-di-config-import-outside-composition-root/platform-bridge': ['platform-is-leaf'],
  'no-providers-import-feature-internals/platform-ui': [
    'no-module-internal-imports',
    'platform-is-leaf',
  ],
};

const fixtureNames = Object.keys(report.expected).sort();
const variantNames = Object.keys(report.variantExpected).sort();
const silentNames = Object.keys(report.silentFired).sort();

describe('dependency-cruiser rule-rot guard', () => {
  it.each(fixtureNames)('%s fires on its violating fixture and nothing else fires', (name) => {
    expect(report.fired[name]).toEqual(report.expected[name]);
  });

  it.each(variantNames)(
    '%s fires its rule and its documented overlaps alone on the path it pins',
    (name) => {
      expect(report.variantFired[name]).toEqual(report.variantExpected[name]);
    }
  );

  it('pins every path alternative the variants add (#330, #419)', () => {
    expect(variantNames).toEqual([
      'components-no-direct-injectable-import/feature-data-providers',
      'components-no-direct-injectable-import/feature-transformers',
      'components-no-direct-injectable-import/module-scrubbers',
      'components-no-direct-injectable-import/module-transformers',
      'components-no-direct-injectable-import/platform-services',
      'module-allowed-folders/widgets',
      'no-components-import-feature-internals/platform-ui',
      'no-components-import-modules/platform-ui',
      'no-di-config-import-outside-composition-root/platform-bridge',
      'no-di-config-import-outside-composition-root/platform-registrar',
      'no-di-config-import-outside-composition-root/shared-component',
      'no-feature-internal-imports/module-components',
      'no-feature-internal-imports/module-transformers',
      'no-feature-ui-to-services/module-scrubbers',
      'no-feature-ui-to-services/platform-services',
      'no-feature-ui-to-services/platform-types',
      'no-module-registrar-import-outside-module-root/feature-registrar',
      'no-providers-import-feature-internals/platform-ui',
      'no-routes-import-feature-internals/protected-route-guard',
      'no-shared-ui-to-http-client/module-component',
      'no-shared-ui-to-http-client/module-hook',
      'no-shared-ui-to-http-client/platform-feature',
      'no-shared-ui-to-http-client/platform-theme',
      'no-shared-ui-to-http-client/platform-ui',
      'platform-is-leaf/apollo-type-import',
      'platform-is-leaf/nested-apollo-copy',
      'user-module-platform-toolkit-only/repository-config',
    ]);
  });

  it.each(silentNames)('%s fires no rule on the exempt path it pins', (name) => {
    expect(report.silentFired[name]).toEqual([]);
  });

  it('pins every exempt path the silent fixtures hold (#419)', () => {
    expect(silentNames).toEqual([
      'module-allowed-folders/components',
      'no-di-config-import-outside-composition-root/shell-registrar-source',
      'no-eager-shell-import-di-bridge/container-holder',
      'no-module-registrar-import-outside-module-root/module-composition-root',
      'no-paint-path-import-di-bridge/container-holder',
      'platform-declared-entries-only/di-entry-files',
      'platform-declared-entries-only/di-types-barrel',
      'platform-is-leaf/inside-the-platform',
      'platform-is-leaf/nested-third-party',
      'platform-shared-layers-no-feature-import/feature-to-shared-layer',
      'user-module-platform-toolkit-only/generated-contract',
      'user-module-platform-toolkit-only/storybook-decorators',
      'user-module-platform-toolkit-only/toolkit-and-third-party',
    ]);
  });

  it('every rule in .dependency-cruiser.js has a fixture', () => {
    expect(report.rules.map((rule) => rule.name).sort()).toEqual(fixtureNames);
  });

  it('only the documented strict-subset rules are allowed to co-fire', () => {
    expect(report.alsoFires).toEqual(DOCUMENTED_SUBSET_OVERLAPS);
  });

  it('only the documented variants co-fire the wider rules (#419)', () => {
    expect(report.variantAlsoFires).toEqual(DOCUMENTED_VARIANT_OVERLAPS);
  });

  it('CLAUDE.md names the live rule count, so the documented scope cannot drift', () => {
    const documentation = readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');

    expect(documentation).toContain(`in ${report.rules.length} rules of hand-written path`);
  });
});

const paintPathEntries = JSON.parse(
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      [
        "import path from 'node:path';",
        `import { FIXTURES } from ${JSON.stringify(pathToFileURL(FIXTURES_FILE).href)};`,
        `const fixture = FIXTURES[${JSON.stringify(PAINT_RULE)}];`,
        'const cases = [fixture.files, ...Object.values(fixture.variants ?? {})];',
        'const imported = (files) => new Set(Object.entries(files).flatMap(([file, body]) =>',
        "  [...body.matchAll(/from '([.][^']*)'/g)].map(([, specifier]) =>",
        '    path.posix.join(path.posix.dirname(file), specifier))));',
        'const entries = (files) => {',
        '  const targets = imported(files);',
        '  return Object.keys(files).filter((file) => {',
        "    const bare = file.replace(/[.]tsx?$/, '');",
        "    return !targets.has(bare) && !targets.has(bare.replace(/[/]index$/, ''));",
        '  });',
        '};',
        'process.stdout.write(JSON.stringify(cases.map(entries)));',
      ].join('\n'),
    ],
    { encoding: 'utf8' }
  )
) as string[][];

const depcruise = require('../../../.dependency-cruiser.js') as {
  forbidden: readonly { name: string; from: { path?: string | readonly string[] } }[];
};

const uncoveredPaintRoots = (paintRoots: readonly string[]): string[] =>
  paintRoots.filter(
    (paintRoot) =>
      !paintPathEntries.some((entries) => entries.some((file) => new RegExp(paintRoot).test(file)))
  );

describe('the paint-path bridge rule (#419, Story 2.24)', () => {
  it('takes only the importing side of each must-fail case as its paint-path entry', () => {
    expect(paintPathEntries).toEqual([['src/modules/user/features/auth/components/login-form.ts']]);
  });

  it('pins a must-fail case under every paint-path root the rule enforces', () => {
    const paintRoots = [
      depcruise.forbidden.find(({ name }) => name === PAINT_RULE)?.from.path ?? [],
    ].flat();

    expect(paintRoots.length).toBeGreaterThan(0);
    expect(uncoveredPaintRoots(paintRoots)).toEqual([]);
  });

  it('reports a root that only the bridge or an intermediate file of a case sits under', () => {
    expect(uncoveredPaintRoots(['^src/modules/user/features/auth/', '^src/platform/'])).toEqual([
      '^src/platform/',
    ]);
  });
});

interface RootReport {
  readonly vacuous: boolean;
  readonly fired: Record<string, string[]>;
}

const rootsReport = JSON.parse(
  execFileSync(process.execPath, [ROOTS_SCRIPT], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
) as Record<string, RootReport>;

const EXPECTED_ROOT_RESULTS: Record<string, string[]> = {
  'leaf/must-fail': ['platform-is-leaf'],
  'leaf/corrected': [],
  'entries/must-fail': ['platform-declared-entries-only'],
  'entries/corrected': [],
  'entries/wildcard-corrected': [],
};

describe('platform boundary rules under either root', () => {
  it.each(['src/platform/', 'src/'])('fires and stays silent as expected under %s', (root) => {
    expect(rootsReport[root]).toEqual({ vacuous: false, fired: EXPECTED_ROOT_RESULTS });
  });

  it('gives the same result for every case under both roots', () => {
    expect(rootsReport['src/']?.fired).toEqual(rootsReport['src/platform/']?.fired);
  });

  it('flags a tree that matches neither root as vacuous instead of passing it', () => {
    expect(rootsReport.mismatched?.vacuous).toBe(true);
    expect(Object.values(rootsReport.mismatched?.fired ?? {}).flat()).toEqual([]);
  });

  it('flags a scenario as vacuous when a single case never reaches the root', () => {
    expect(rootsReport['one-case-off-root']?.vacuous).toBe(true);
  });
});

const moduleRootsReport = JSON.parse(
  execFileSync(process.execPath, [MODULE_ROOTS_SCRIPT], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
) as Record<string, RootReport>;

const PARAMETERISED_RULES = [
  'module-allowed-folders',
  'feature-allowed-folders',
  'no-lib-to-features',
  'no-cross-feature-imports',
  'no-feature-internal-imports',
  'feature-hooks-file-convention',
  'no-components-to-repositories',
  'no-components-to-store',
  'no-store-to-feature-ui',
  'tests-module-allowed-folders',
  'tests-feature-allowed-folders',
];

const ROOT_CO_FIRES: Record<string, Record<string, string[]>> = {
  'src/modules/': {
    'no-store-to-feature-ui': [
      'injectable-classes-no-value-imports',
      'no-feature-internal-imports',
    ],
  },
  'src/platform/': {
    'no-lib-to-features': ['platform-shared-layers-no-feature-import'],
    'no-feature-internal-imports': ['platform-shared-layers-no-feature-import'],
    'no-store-to-feature-ui': [
      'no-feature-internal-imports',
      'platform-shared-layers-no-feature-import',
    ],
  },
};

const expectedUnder = (root: string): Record<string, string[]> =>
  Object.fromEntries(
    PARAMETERISED_RULES.flatMap((rule) => [
      [`${rule}/mustFail`, [rule, ...(ROOT_CO_FIRES[root]?.[rule] ?? [])].sort()],
      [`${rule}/corrected`, []],
    ])
  );

describe('the intra-module rules under a module and the platform root (#419, Story 2.23)', () => {
  it.each(['src/modules/', 'src/platform/'])(
    'fires and stays silent as expected under %s',
    (root) => {
      expect(moduleRootsReport[root]).toEqual({ vacuous: false, fired: expectedUnder(root) });
    }
  );

  it('flags a tree that matches neither root as vacuous instead of passing it', () => {
    expect(moduleRootsReport.mismatched?.vacuous).toBe(true);
    expect(Object.values(moduleRootsReport.mismatched?.fired ?? {}).flat()).toEqual([]);
  });

  it('flags a scenario as vacuous when a single case never reaches the module root', () => {
    expect(moduleRootsReport['one-case-off-root']?.vacuous).toBe(true);
  });
});
