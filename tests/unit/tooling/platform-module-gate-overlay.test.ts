import fs from 'fs';
import path from 'path';

import YAML from 'yaml';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const overlayRoot = path.join(repoRoot, 'scripts/platform-module/overlay');
const GATES_MK = path.join(overlayRoot, 'make/gates.mk');
const WORKFLOWS = path.join(overlayRoot, '.github/workflows');
const FIXTURES = path.join(overlayRoot, 'tests/fixtures/gates');
const REQUIRED_CHECKS = path.join(repoRoot, 'scripts/platform-module/required-checks.list');
const ADR = path.join(repoRoot, 'docs/adr/008-platform-module-package.md');

const ADR_SENTENCE = 'runs the same gate set at the same thresholds';

const ADR_GATE_FAMILIES: [string, string][] = [
  ['coverage', 'coverage'],
  ['Stryker', 'mutation'],
  ['jscpd', 'jscpd'],
  ['rust-code-analysis', 'metrics'],
  ['class naming', 'class-naming'],
  ['DI collaborator rules', 'di-rules'],
  ['dependency-cruiser', 'depcruise'],
  ['ESLint', 'eslint'],
  ['compat/compat', 'compat'],
  ['i18n parity', 'i18n'],
  ['jest-axe', 'a11y'],
  ['Storybook', 'storybook'],
  ['CodeQL', 'codeql'],
  ['gitleaks', 'gitleaks'],
  ['Trivy', 'trivy'],
  ['licences', 'licences'],
  ['commitlint', 'commitlint'],
  ['actionlint', 'actionlint'],
  ['zizmor', 'zizmor'],
  ['gate ratchet', 'gate-ratchet'],
];

const CRM_LINT_FAMILIES = ['tsc', 'markdown', 'lockfile', 'shell', 'docs', 'gate-copies'];

const PLATFORM_RELEASE_FAMILIES = ['platform-api'];

interface WorkflowJob {
  name?: string;
  strategy?: { matrix?: unknown };
}

interface Workflow {
  name?: string;
  on?: Record<string, unknown>;
  jobs?: Record<string, WorkflowJob>;
}

interface NamedWorkflow {
  file: string;
  workflow: Workflow;
}

const readText = (file: string): string => fs.readFileSync(file, 'utf-8');

const adrGateItems = (adr: string): string[] => {
  const lines = adr.split('\n');
  const start = lines.findIndex((line) => line.includes(ADR_SENTENCE));
  const rest = lines.slice(start);
  const end = rest.findIndex((line) => line.trimEnd().endsWith('.'));
  const sentence = rest
    .slice(0, end + 1)
    .map((line) => line.trim())
    .join(' ');
  const list = sentence.slice(sentence.indexOf('):') + 2, sentence.lastIndexOf('.')).trim();
  const items = list.split(/,\s+/);
  const last = items.pop() ?? '';
  return [...items, ...last.split(/\s+and\s+(?=its\b|[A-Za-z`])/)].map((item) => item.trim());
};

const familiesOfAdr = (items: string[]): { families: string[]; unmapped: string[] } => {
  const families: string[] = [];
  const unmapped: string[] = [];
  items.forEach((item) => {
    const match = ADR_GATE_FAMILIES.filter(([keyword]) => item.includes(keyword));
    if (match.length === 1) families.push(String(match[0]?.[1]));
    else unmapped.push(item);
  });
  return { families, unmapped };
};

const gateTargets = (makefile: string): Map<string, string> => {
  const block = /^GATE_TARGETS = \\\n((?:\t.+\n)+)/m.exec(makefile)?.[1] ?? '';
  return new Map(
    block
      .split('\n')
      .map((line) => line.replace(/\\$/, '').trim())
      .filter(Boolean)
      .map((pair) => pair.split('=') as [string, string])
  );
};

const definedTargets = (makefile: string): Set<string> =>
  new Set(Array.from(makefile.matchAll(/^([a-z][a-z0-9-]*):/gm), (match) => String(match[1])));

const loadWorkflows = (dir: string): NamedWorkflow[] =>
  fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.yml'))
    .sort()
    .map((file) => ({ file, workflow: YAML.parse(readText(path.join(dir, file))) as Workflow }));

const gateJobNames = (workflow: Workflow): string[] =>
  Object.entries(workflow.jobs ?? {})
    .filter(([, job]) => job.strategy?.matrix === undefined)
    .map(([id, job]) => job.name ?? id);

const checkRuns = (workflows: NamedWorkflow[]): string[] =>
  workflows
    .filter(({ workflow }) => 'pull_request' in (workflow.on ?? {}))
    .flatMap(({ workflow }) =>
      gateJobNames(workflow).map((job) => `${String(workflow.name)} / ${job}`)
    );

const familyFindings = (
  families: string[],
  targets: Map<string, string>,
  defined: Set<string>,
  workflows: NamedWorkflow[],
  fixtureDirs: Map<string, number>
): string[] =>
  families.flatMap((family) => {
    const findings: string[] = [];
    const target = targets.get(family);
    if (target === undefined || !defined.has(target)) findings.push(`${family}: no make target`);
    const workflow = workflows.find(({ workflow: { name } }) => name === family)?.workflow;
    if (workflow === undefined || gateJobNames(workflow).length === 0) {
      findings.push(`${family}: no workflow job`);
    }
    if ((fixtureDirs.get(family) ?? 0) === 0) findings.push(`${family}: no fixture`);
    return findings;
  });

const recipeOf = (makefile: string, target: string): string =>
  new RegExp(`^${target}:[^\n]*\n((?:\t[^\n]*\n)+)`, 'm').exec(makefile)?.[1] ?? '';

const coverageFindings = (makefile: string): string[] =>
  /--coverage=false\b/.test(recipeOf(makefile, 'test-a11y'))
    ? []
    : ['test-a11y: collects coverage, so its global threshold fails a run with no axe violation'];

const API_GATE_STEPS = [
  './node_modules/.bin/tsc -p tsconfig.build.json',
  'node scripts/lint-platform-api.mjs',
  'sh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)',
];

const SOURCE_EXPORTS = path.join(overlayRoot, 'config/source-exports.json');
const NOT_RENDERED_UI_KEYS = ['./ui/render-with-theme'];

const a11yFolders = (makefile: string): string[] =>
  (/^A11Y_TESTS \?= (.+)$/m.exec(makefile)?.[1] ?? '').split(/\s+/).filter(Boolean);

const uiComponentKeys = (sourceExports: Record<string, string>): string[] =>
  Object.entries(sourceExports)
    .filter(([key, target]) => key.startsWith('./ui/') && target.endsWith('.tsx'))
    .map(([key]) => key)
    .filter((key) => !NOT_RENDERED_UI_KEYS.includes(key))
    .sort();

const axeTestTexts = (folders: string[]): string[] =>
  folders
    .flatMap((folder) =>
      fs
        .readdirSync(path.join(repoRoot, folder), { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.tsx'))
        .map((file) => readText(path.join(repoRoot, folder, file)))
    )
    .filter((text) => text.includes('expectNoA11yViolations('));

const a11yCoverageFindings = (keys: string[], texts: string[]): string[] =>
  keys
    .filter(
      (key) => !texts.some((text) => text.includes(`'@vilnacrm/platform-module${key.slice(1)}'`))
    )
    .map((key) => `${key}: no test under A11Y_TESTS runs it through expectNoA11yViolations`);

const apiGateFindings = (makefile: string, workflow: string): string[] => {
  const recipe = recipeOf(makefile, 'check-platform-api');
  const at = API_GATE_STEPS.map((step) => recipe.indexOf(step));
  return [
    ...API_GATE_STEPS.filter((_, index) => at[index] === -1).map(
      (step) => `check-platform-api: lacks ${step}`
    ),
    ...(at.includes(-1) || at.every((index, step) => step === 0 || index > (at[step - 1] ?? 0))
      ? []
      : ['check-platform-api: does not build dist before checking the API and the version']),
    ...(/fetch-depth: 0\n/.test(workflow) ? [] : ['platform-api: checks out without full history']),
  ];
};

const setFindings = (label: string, expected: string[], actual: string[]): string[] => [
  ...expected.filter((item) => !actual.includes(item)).map((item) => `${label} lacks ${item}`),
  ...actual.filter((item) => !expected.includes(item)).map((item) => `${label} has extra ${item}`),
];

const fixtureCounts = (dir: string): Map<string, number> =>
  new Map(
    fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => [
        entry.name,
        fs.readdirSync(path.join(dir, entry.name), { recursive: true }).length,
      ])
  );

const makefile = readText(GATES_MK);
const workflows = loadWorkflows(WORKFLOWS);
const targets = gateTargets(makefile);
const adrItems = adrGateItems(readText(ADR));
const requiredChecks = readText(REQUIRED_CHECKS).split('\n').filter(Boolean);
const expectedFamilies = [
  ...familiesOfAdr(adrItems).families,
  ...CRM_LINT_FAMILIES,
  ...PLATFORM_RELEASE_FAMILIES,
].sort();

describe('platform-module gate families (Story 8.3 AC 5)', () => {
  it('reads every gate of the ADR-008 gate-parity sentence', () => {
    expect(adrItems).toHaveLength(ADR_GATE_FAMILIES.length);
    expect(familiesOfAdr(adrItems).unmapped).toEqual([]);
  });

  it('declares the ADR-008 gates, the crm make lint families and the release API check', () => {
    expect(expectedFamilies).toHaveLength(27);
    expect([...targets.keys()].sort()).toEqual(expectedFamilies);
  });

  it('gives every family a make target, a workflow job and a non-empty fixture directory', () => {
    expect(
      familyFindings(
        expectedFamilies,
        targets,
        definedTargets(makefile),
        workflows,
        fixtureCounts(FIXTURES)
      )
    ).toEqual([]);
  });

  it('fails an ADR-008 gate that no family covers, naming it', () => {
    expect(familiesOfAdr([...adrItems, 'Semgrep']).unmapped).toEqual(['Semgrep']);
  });

  it('fails a family whose fixture directory is gone, naming it', () => {
    const counts = fixtureCounts(FIXTURES);
    counts.delete('jscpd');
    expect(
      familyFindings(expectedFamilies, targets, definedTargets(makefile), workflows, counts)
    ).toEqual(['jscpd: no fixture']);
  });

  it('fails a family with no make target and no workflow, naming both', () => {
    const lessTargets = new Map(targets);
    lessTargets.delete('zizmor');
    const lessWorkflows = workflows.filter(({ workflow }) => workflow.name !== 'zizmor');
    expect(
      familyFindings(
        expectedFamilies,
        lessTargets,
        definedTargets(makefile),
        lessWorkflows,
        fixtureCounts(FIXTURES)
      )
    ).toEqual(['zizmor: no make target', 'zizmor: no workflow job']);
  });

  it('counts a mutation family whose only job is the sharded matrix as having no gate job', () => {
    const shardOnly = workflows.map((entry) =>
      entry.workflow.name === 'mutation'
        ? {
            ...entry,
            workflow: { ...entry.workflow, jobs: { shard: { strategy: { matrix: {} } } } },
          }
        : entry
    );
    expect(
      familyFindings(
        expectedFamilies,
        targets,
        definedTargets(makefile),
        shardOnly,
        fixtureCounts(FIXTURES)
      )
    ).toEqual(['mutation: no workflow job']);
  });
});

describe('platform-module a11y gate recipe (Story 8.3 AC 5)', () => {
  it('runs jest-axe without coverage, as crm test-a11y-unit does', () => {
    expect(recipeOf(makefile, 'test-a11y')).toContain('$(A11Y_TESTS)');
    expect(coverageFindings(makefile)).toEqual([]);
  });

  it('fails a recipe that collects coverage over the partial a11y run, naming it', () => {
    const covered = makefile.replace(' --coverage=false $(A11Y_TESTS)', ' $(A11Y_TESTS)');
    expect(covered).not.toBe(makefile);
    expect(coverageFindings(covered)).toEqual([
      'test-a11y: collects coverage, so its global threshold fails a run with no axe violation',
    ]);
  });

  const uiKeys = uiComponentKeys(JSON.parse(readText(SOURCE_EXPORTS)) as Record<string, string>);
  const axeTexts = axeTestTexts(a11yFolders(makefile));

  it('runs every rendered ui entry through jest-axe', () => {
    expect(uiKeys.length).toBeGreaterThan(5);
    expect(a11yCoverageFindings(uiKeys, axeTexts)).toEqual([]);
  });

  it('fails a ui entry that no axe test imports, naming it', () => {
    expect(a11yCoverageFindings([...uiKeys, './ui/ui-unchecked'], axeTexts)).toEqual([
      './ui/ui-unchecked: no test under A11Y_TESTS runs it through expectNoA11yViolations',
    ]);
  });
});

describe('platform-module API and version gate on pull requests (Story 8.2)', () => {
  const workflow = readText(path.join(WORKFLOWS, 'platform-api.yml'));

  it('builds dist, then checks the API reports and the version bump against the base', () => {
    expect(apiGateFindings(makefile, workflow)).toEqual([]);
    expect(workflow).toContain('make check-platform-api PLATFORM_VERSION_BASE=');
  });

  it('fails a recipe that checks the reports before building dist, naming it', () => {
    const unbuilt = makefile.replace(
      '\t./node_modules/.bin/tsc -p tsconfig.build.json\n\tnode scripts/lint-platform-api.mjs\n',
      '\tnode scripts/lint-platform-api.mjs\n\t./node_modules/.bin/tsc -p tsconfig.build.json\n'
    );
    expect(unbuilt).not.toBe(makefile);
    expect(apiGateFindings(unbuilt, workflow)).toEqual([
      'check-platform-api: does not build dist before checking the API and the version',
    ]);
  });

  it('fails a recipe without the version check and a shallow checkout, naming both', () => {
    const versionless = makefile.replace(
      '\tsh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)\n',
      ''
    );
    expect(apiGateFindings(versionless, workflow.replace('fetch-depth: 0\n', ''))).toEqual([
      'check-platform-api: lacks sh scripts/check-platform-version.sh $(PLATFORM_VERSION_BASE)',
      'platform-api: checks out without full history',
    ]);
  });
});

describe('platform-module required checks (Story 8.3 AC 6)', () => {
  it('lists every pull-request gate job once, and nothing else', () => {
    expect(requiredChecks).toHaveLength(27);
    expect(new Set(requiredChecks).size).toBe(requiredChecks.length);
    expect(setFindings('required-checks.list', checkRuns(workflows), requiredChecks)).toEqual([]);
  });

  it('leaves the release workflow, which no pull request triggers, out of the list', () => {
    expect(requiredChecks.some((row) => row.startsWith('release /'))).toBe(false);
    expect(workflows.map(({ file }) => file)).toContain('autorelease.yml');
  });

  it('fails an extra job, a missing row and a renamed job, naming each', () => {
    const changed = workflows.map((entry) => {
      if (entry.workflow.name === 'tsc') {
        return {
          ...entry,
          workflow: { ...entry.workflow, jobs: { tsc: { name: 'tsc' }, extra: { name: 'extra' } } },
        };
      }
      if (entry.workflow.name === 'jscpd') {
        return {
          ...entry,
          workflow: { ...entry.workflow, jobs: { jscpd: { name: 'duplication' } } },
        };
      }
      return entry;
    });
    const rows = requiredChecks.filter((row) => row !== 'eslint / eslint');
    expect(setFindings('required-checks.list', checkRuns(changed), rows)).toEqual([
      'required-checks.list lacks eslint / eslint',
      'required-checks.list lacks jscpd / duplication',
      'required-checks.list lacks tsc / extra',
      'required-checks.list has extra jscpd / jscpd',
    ]);
  });
});
