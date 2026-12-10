import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const FIXTURES = 'tests/fixtures/gates';
const RCA_INSTALL_TARGET = '\\$\\(RCA_DIR\\)/rust-code-analysis-cli';
const RCA_SHA256 = /^RCA_SHA256 = [0-9a-f]{64}$/m;
const STRICT_API_LINT = '\tnode scripts/lint-platform-api.mjs\n';

interface GateSources {
  codeql: string;
  gateRatchet: string;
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

const realSources = (): GateSources => ({
  codeql: read('.github/workflows/codeql.yml'),
  gateRatchet: read('.github/workflows/gate-ratchet.yml'),
  gates: read('make/gates.mk'),
  release: read('make/release.mk'),
  setups: Object.fromEntries(setupScripts(FIXTURES).map((file) => [file, read(file)])),
});

const recipeOf = (makefile: string, target: string): string =>
  new RegExp(`^${target}:[^\\n]*\\n((?:\\t[^\\n]*\\n)+)`, 'm').exec(makefile)?.[0] ?? '';

const workflowFindings = ({ codeql, gateRatchet }: GateSources): string[] => {
  const findings: string[] = [];
  if (!codeql.includes("cancel-in-progress: ${{ github.event_name == 'pull_request' }}")) {
    findings.push('codeql cancels a push or scheduled analysis of main');
  }
  if (!codeql.includes('group: codeql-${{ github.event_name }}-')) {
    findings.push('codeql shares one concurrency group across events');
  }
  if (!gateRatchet.includes('ref: ${{ github.event.pull_request.head.sha }}')) {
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

  it('fails cancelled main analyses and a ratchet that reads the merge commit', () => {
    const sources = realSources();
    expect(
      findings({
        ...sources,
        codeql: sources.codeql
          .replace("${{ github.event_name == 'pull_request' }}", 'true')
          .replace('codeql-${{ github.event_name }}-', 'codeql-'),
        gateRatchet: sources.gateRatchet.replace(
          'ref: ${{ github.event.pull_request.head.sha }}',
          ''
        ),
      })
    ).toEqual([
      'codeql cancels a push or scheduled analysis of main',
      'codeql shares one concurrency group across events',
      'gate-ratchet checks out the merge commit, not the pull-request head',
    ]);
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
