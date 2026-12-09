import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(__dirname, '..', '..', '..');
const CRUISE_SCRIPT = path.join(ROOT, 'scripts', 'ci', 'cruise-depcruise-fixtures.mjs');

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
  'no-feature-direct-http-client': ['injectable-classes-no-value-imports'],
  'no-feature-internal-imports': ['injectable-classes-no-value-imports'],
  'no-repositories-to-ui-hooks': ['injectable-classes-no-value-imports'],
  'no-store-direct-http-client': ['injectable-classes-no-value-imports'],
  'src-module-name-kebab-case': ['injectable-classes-no-value-imports'],
  'no-store-to-feature-ui': ['injectable-classes-no-value-imports', 'no-feature-internal-imports'],
};

const DOCUMENTED_VARIANT_OVERLAPS: Record<string, string[]> = {
  'no-components-import-feature-internals/platform-ui': [
    'no-components-import-modules',
    'no-module-internal-imports',
  ],
  'no-providers-import-feature-internals/platform-ui': [
    'no-components-import-feature-internals',
    'no-components-import-modules',
    'no-module-internal-imports',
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
      'components-no-direct-injectable-import/module-transformers',
      'components-no-direct-injectable-import/platform-services',
      'module-allowed-folders/widgets',
      'no-components-import-feature-internals/platform-ui',
      'no-components-import-modules/platform-ui',
      'no-di-config-import-outside-composition-root/platform-bridge',
      'no-di-config-import-outside-composition-root/platform-registrar',
      'no-di-config-import-outside-composition-root/shared-component',
      'no-feature-internal-imports/module-components',
      'no-feature-ui-to-services/platform-services',
      'no-providers-import-feature-internals/platform-ui',
      'no-routes-import-feature-internals/protected-route-guard',
      'no-shared-ui-to-http-client/platform-ui',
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
      'no-paint-path-import-di-bridge/container-holder',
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
