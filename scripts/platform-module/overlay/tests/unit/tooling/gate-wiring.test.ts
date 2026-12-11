import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const FIXTURES = 'tests/fixtures/gates';
const WORKFLOWS = '.github/workflows';
const RCA_INSTALL_TARGET = '\\$\\(RCA_DIR\\)/rust-code-analysis-cli';
const RCA_SHA256 = /^RCA_SHA256 = [0-9a-f]{64}$/m;
const STRICT_API_LINT = '\tnode scripts/lint-platform-api.mjs\n';
const PR_ONLY_CANCEL = "\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n";
const MAIN_GUARD = `if [ "$RELEASE_REF" != 'refs/heads/main' ]; then`;
const MAIN_GUARD_STEP = '      - name: Refuse to release from a ref other than main\n';

interface GateSources {
  workflows: Record<string, string>;
  gates: string;
  release: string;
  setups: Record<string, string>;
}

const read = (file: string): string => fs.readFileSync(path.join(repoRoot, file), 'utf-8');

const setupScripts = (dir: string): string[] =>
  fs
    .readdirSync(path.join(repoRoot, dir), { recursive: true, encoding: 'utf-8' })
    .filter((file) => path.basename(file) === 'setup.sh')
    .map((file) => path.join(dir, file).split(path.sep).join('/'))
    .sort();

const workflowFiles = (): string[] =>
  fs
    .readdirSync(path.join(repoRoot, WORKFLOWS))
    .filter((file) => file.endsWith('.yml'))
    .sort();

const realSources = (): GateSources => ({
  workflows: Object.fromEntries(
    workflowFiles().map((file) => [file, read(`${WORKFLOWS}/${file}`)])
  ),
  gates: read('make/gates.mk'),
  release: read('make/release.mk'),
  setups: Object.fromEntries(setupScripts(FIXTURES).map((file) => [file, read(file)])),
});

const recipeOf = (makefile: string, target: string): string =>
  new RegExp(`^${target}:[^\\n]*\\n((?:\\t[^\\n]*\\n)+)`, 'm').exec(makefile)?.[0] ?? '';

const runsOnMain = (workflow: string): boolean =>
  /^ {2}(push|schedule):$/m.test(workflow) && !workflow.includes('\n  cancel-in-progress: false\n');

const concurrencyFindings = ([file, workflow]: [string, string]): string[] => {
  const name = file.replace(/\.yml$/, '');
  const findings: string[] = [];
  if (!workflow.includes(PR_ONLY_CANCEL)) {
    findings.push(`${name} cancels a push or scheduled run of main`);
  }
  if (!workflow.includes(`\n  group: ${name}-\${{ github.event_name }}-`)) {
    findings.push(`${name} shares one concurrency group across events`);
  }
  return findings;
};

const releaseGuarded = (release: string): boolean => {
  const guard = release.indexOf(MAIN_GUARD_STEP);
  return (
    guard !== -1 &&
    guard < release.indexOf('      - name: Checkout code\n') &&
    release.includes('RELEASE_REF: ${{ github.ref }}') &&
    release.includes(MAIN_GUARD)
  );
};

const workflowFindings = ({ workflows }: GateSources): string[] => {
  const findings = Object.entries(workflows)
    .filter(([, workflow]) => runsOnMain(workflow))
    .flatMap(concurrencyFindings);
  if (!releaseGuarded(workflows['autorelease.yml'] ?? '')) {
    findings.push('release publishes from a ref other than main');
  }
  if (
    !(workflows['gate-ratchet.yml'] ?? '').includes(
      'ref: ${{ github.event.pull_request.head.sha }}'
    )
  ) {
    findings.push('gate-ratchet checks out the merge commit, not the pull-request head');
  }
  return findings;
};

const makeFindings = ({ gates, release }: GateSources): string[] => {
  const findings: string[] = [];
  if (!/^lint-metrics: \$\(RCA_BIN\) /m.test(gates)) {
    findings.push('lint-metrics does not install rust-code-analysis first');
  }
  if (!RCA_SHA256.test(gates) || !recipeOf(gates, RCA_INSTALL_TARGET).includes('sha256sum -c')) {
    findings.push('rust-code-analysis is installed without its pinned sha256');
  }
  if (!recipeOf(gates, 'lint-compat').includes('$(ESLINT_ONE_RULE) compat/compat ')) {
    findings.push('lint-compat runs rules other than compat/compat');
  }
  if (!recipeOf(release, 'platform-sbom').includes('$(TRIVY_RUN) $(TRIVY_IMAGE)')) {
    findings.push('platform-sbom runs Trivy without the shared cache mount');
  }
  if (!recipeOf(release, 'platform-package').includes(STRICT_API_LINT)) {
    findings.push('platform-package rewrites the API reports instead of checking them');
  }
  return findings;
};

const setupFindings = ({ setups }: GateSources): string[] =>
  Object.entries(setups)
    .filter(([, source]) => /\bsed\s+-i\b/.test(source))
    .map(([file]) => `${file} edits in place with sed -i, which BSD sed rejects`);

const findings = (sources: GateSources): string[] => [
  ...workflowFindings(sources),
  ...makeFindings(sources),
  ...setupFindings(sources),
];

describe('the gate workflows, make targets and fixture setups', () => {
  it('reads the fixture setup scripts, so the sed check is never vacuous', () => {
    expect(Object.keys(realSources().setups)).toContain(`${FIXTURES}/gate-ratchet/setup.sh`);
  });

  it('holds every wiring rule', () => {
    expect(findings(realSources())).toEqual([]);
  });

  it('sweeps every workflow that runs on main, so the concurrency check is never vacuous', () => {
    const onMain = Object.entries(realSources().workflows)
      .filter(([, workflow]) => runsOnMain(workflow))
      .map(([file]) => file);
    expect(onMain).toEqual(
      expect.arrayContaining(['codeql.yml', 'depcruise.yml', 'gitleaks.yml', 'mutation.yml'])
    );
    expect(onMain).toContain('trivy.yml');
    expect(onMain).not.toContain('autorelease.yml');
  });

  it('fails a push or scheduled run of main that a newer run can cancel', () => {
    const sources = realSources();
    const legacy = (file: string): string => {
      const name = file.replace(/\.yml$/, '');
      return (sources.workflows[file] ?? '')
        .replace(PR_ONLY_CANCEL, '\n  cancel-in-progress: true\n')
        .replace(`${name}-\${{ github.event_name }}-`, `${name}-`);
    };
    const files = ['codeql.yml', 'depcruise.yml', 'gitleaks.yml', 'mutation.yml', 'trivy.yml'];
    const workflows = { ...sources.workflows };
    files.forEach((file) => {
      workflows[file] = legacy(file);
    });
    expect(findings({ ...sources, workflows })).toEqual(
      files.flatMap((file) => [
        `${file.replace(/\.yml$/, '')} cancels a push or scheduled run of main`,
        `${file.replace(/\.yml$/, '')} shares one concurrency group across events`,
      ])
    );
  });

  it('fails a release that a dispatch from another ref can publish', () => {
    const sources = realSources();
    const release = sources.workflows['autorelease.yml'] ?? '';
    const guard = release.indexOf(MAIN_GUARD_STEP);
    const step = release.slice(guard, release.indexOf('      - name: ', guard + 1));
    const unguarded = release.replace(step, '');
    const late = unguarded.replace(
      '      - name: Decide whether',
      `${step}      - name: Decide whether`
    );
    const workflows = (text: string): Record<string, string> => ({
      ...sources.workflows,
      'autorelease.yml': text,
    });
    expect(unguarded).not.toContain(MAIN_GUARD);
    expect(findings({ ...sources, workflows: workflows(unguarded) })).toEqual([
      'release publishes from a ref other than main',
    ]);
    expect(findings({ ...sources, workflows: workflows(late) })).toEqual([
      'release publishes from a ref other than main',
    ]);
  });

  it('fails a ratchet that reads the merge commit', () => {
    const sources = realSources();
    const ratchet = (sources.workflows['gate-ratchet.yml'] ?? '').replace(
      'ref: ${{ github.event.pull_request.head.sha }}',
      ''
    );
    expect(
      findings({ ...sources, workflows: { ...sources.workflows, 'gate-ratchet.yml': ratchet } })
    ).toEqual(['gate-ratchet checks out the merge commit, not the pull-request head']);
  });

  it('fails an unpinned metrics binary, a full-config compat run and an uncached SBOM', () => {
    const sources = realSources();
    expect(
      findings({
        ...sources,
        gates: sources.gates
          .replace('lint-metrics: $(RCA_BIN) ', 'lint-metrics: ')
          .replace('sha256sum -c', 'true')
          .replace('$(ESLINT_ONE_RULE) compat/compat ', '$(BIN)/eslint --no-warn-ignored '),
        release: sources.release.replace(
          '$(TRIVY_RUN) $(TRIVY_IMAGE)',
          'docker run $(TRIVY_IMAGE)'
        ),
      })
    ).toEqual([
      'lint-metrics does not install rust-code-analysis first',
      'rust-code-analysis is installed without its pinned sha256',
      'lint-compat runs rules other than compat/compat',
      'platform-sbom runs Trivy without the shared cache mount',
    ]);
  });

  it('fails a release package that rewrites the API reports it should check', () => {
    const sources = realSources();
    const release = sources.release.replace(
      STRICT_API_LINT,
      '\tnode scripts/lint-platform-api.mjs --local\n'
    );
    expect(release).not.toBe(sources.release);
    expect(findings({ ...sources, release })).toEqual([
      'platform-package rewrites the API reports instead of checking them',
    ]);
  });

  it('fails a fixture setup that edits a file in place with sed -i', () => {
    const sources = realSources();
    const file = `${FIXTURES}/gate-ratchet/setup.sh`;
    expect(
      findings({
        ...sources,
        setups: { ...sources.setups, [file]: "sed -i 's/a/b/' jest.config.ts\n" },
      })
    ).toEqual([`${file} edits in place with sed -i, which BSD sed rejects`]);
  });
});
