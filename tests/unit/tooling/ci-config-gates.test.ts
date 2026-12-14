/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const readRepoFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf-8');

const readWorkflow = (name: string): string => readRepoFile(path.join('.github/workflows', name));

// Rationale comments name the very actions these gates ban, so scan directives, not prose.
const directivesOf = (contents: string): string => contents.replace(/^[ \t]*#.*$/gm, '');

const usesRefsOf = (contents: string): string[] =>
  contents.match(/^[ \t]*-?[ \t]*uses: .*$/gm) ?? [];

const LOCAL_WORKFLOW_REF = /^ {4}uses: \.\/\.github\/workflows\/[a-z-]+\.yml$/;

const CRM_WORKFLOWS = '.github/workflows';
const PLATFORM_MODULE_WORKFLOWS = 'scripts/platform-module/overlay/.github/workflows';

const workflowFilesIn = (folder: string): string[] =>
  fs
    .readdirSync(path.join(repoRoot, folder))
    .filter((entry) => entry.endsWith('.yml') || entry.endsWith('.yaml'))
    .sort();

const workflowEntries = (): [string, string][] => [
  ...workflowFilesIn(CRM_WORKFLOWS).map((entry): [string, string] => [entry, readWorkflow(entry)]),
  ...workflowFilesIn(PLATFORM_MODULE_WORKFLOWS).map((entry): [string, string] => [
    `${PLATFORM_MODULE_WORKFLOWS}/${entry}`,
    readRepoFile(path.join(PLATFORM_MODULE_WORKFLOWS, entry)),
  ]),
];

describe('workflow-security gate (issue #174)', () => {
  const makefile = readRepoFile('Makefile');
  const workflow = readWorkflow('workflow-security.yml');

  it('pins zizmor by digest and audits every workflow at the medium severity threshold', () => {
    expect(makefile).toMatch(
      /^ZIZMOR_IMAGE\s+= ghcr\.io\/zizmorcore\/zizmor:\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/m
    );
    expect(makefile).toMatch(/^ZIZMOR_ARGS\s+=.*--min-severity medium/m);
    // Load-bearing: at the default persona, excessive-permissions does not fire on a
    // workflow-level `permissions: write-all` in a single-job workflow.
    expect(makefile).toMatch(/^ZIZMOR_ARGS\s+=.*--persona pedantic/m);
    expect(makefile).toContain(
      '$(ZIZMOR_IMAGE) $(ZIZMOR_ARGS) .github/workflows/ $(PLATFORM_MODULE_WORKFLOWS)\n'
    );
  });

  it('audits, lints and shell-checks the platform-module overlay beside crm itself', () => {
    const overlayWorkflows = '$(wildcard scripts/platform-module/overlay/.github/workflows/*.yml)';
    const crmWorkflows = '$(wildcard .github/workflows/*.yml .github/workflows/*.yaml)';

    expect(makefile).toMatch(/^PLATFORM_MODULE_WORKFLOWS +=/m);
    expect(makefile).toContain(`= ${overlayWorkflows}\n`);
    expect(makefile).toContain(
      `$(ACTIONLINT_IMAGE) -shellcheck= $(if $(PLATFORM_MODULE_WORKFLOWS),${crmWorkflows} ` +
        '$(PLATFORM_MODULE_WORKFLOWS))\n'
    );
    expect(makefile).toMatch(/^SHELL_LINT_PATHS\s+=.* scripts\/platform-module\/\*\.sh /m);
    const shellLintPaths = /^SHELL_LINT_PATHS\s+=.*$/m.exec(makefile)?.[0] ?? '';
    expect(makefile).toMatch(/^SHELL_LINT_PATHS\s+=.* scripts\/bootstrap\/\*\.sh /m);
    expect(shellLintPaths).toContain(' scripts/platform-module/overlay/scripts/*.sh ');
    expect(makefile).toContain(
      "depcruise --exclude '^\\.stryker-tmp/|^src/api/generated/|" +
        "^scripts/platform-module/overlay/' ."
    );
  });

  it('reads the overlay workflows into the pin checks beside the crm workflows', () => {
    const names = workflowEntries().map(([name]) => name);
    const overlay = names.filter((name) => name.startsWith(`${PLATFORM_MODULE_WORKFLOWS}/`));

    expect(names.filter((name) => !name.includes('/')).length).toBeGreaterThanOrEqual(38);
    expect(overlay.length).toBeGreaterThanOrEqual(27);
    expect(overlay).toContain(`${PLATFORM_MODULE_WORKFLOWS}/autorelease.yml`);
  });

  it('fails rather than reads an empty list when a workflow folder is missing', () => {
    expect(() => workflowFilesIn('scripts/platform-module/overlay/.github/missing')).toThrow(
      'ENOENT'
    );
  });

  it('runs the gate through the Makefile target so the pin cannot fork from the local run', () => {
    expect(directivesOf(workflow)).toContain('run: make lint-zizmor');
  });

  it('blocks every pull request to main rather than a filtered subset', () => {
    expect(workflow).toMatch(/on:\n {2}pull_request:\n {4}branches: \['main'\]/);
    expect(directivesOf(workflow)).not.toContain('paths:');
  });

  it('keeps the gate out of `make lint`, whose aggregate is mirrored by CI_LINT_TARGETS', () => {
    const lintAggregate = makefile.match(/^lint: (.*?) ## /m);

    expect(lintAggregate).not.toBeNull();
    expect(lintAggregate?.[1]).not.toContain('lint-zizmor');
  });
});

describe('workflow action-pin hygiene (issue #174)', () => {
  const workflows = workflowEntries();

  it.each(workflows)('%s pins every action to a full commit SHA', (_name, contents) => {
    const refs = usesRefsOf(contents);

    expect(refs.length).toBeGreaterThan(0);
    refs
      .filter((ref) => !LOCAL_WORKFLOW_REF.test(ref))
      .forEach((ref) => expect(ref).toMatch(/uses: \S+@[0-9a-f]{40}(?: #.*)?$/));
  });

  it('exempts only in-repo reusable workflows, run from the same commit as the caller', () => {
    const local = workflows
      .filter(([name]) => !name.includes('/'))
      .flatMap(([, contents]) =>
        usesRefsOf(contents).filter((ref) => LOCAL_WORKFLOW_REF.test(ref))
      );

    expect(local).toEqual(['    uses: ./.github/workflows/autorelease.yml']);
  });

  it.each(workflows)('%s uses no archived or mutable-branch action', (_name, contents) => {
    usesRefsOf(contents).forEach((ref) => {
      expect(ref).not.toContain('tibdex/github-app-token');
      expect(ref).not.toContain('actions/create-release');
      expect(ref).not.toContain('norwd/fmtya');
      expect(ref).not.toMatch(/# (main|master)$/);
    });
  });
});

describe('scorecard posture monitor (issue #175)', () => {
  const workflow = readWorkflow('scorecard.yml');

  it('runs on the weekly cron and on push to main so the score is diffable run over run', () => {
    expect(workflow).toContain("- cron: '30 2 * * 1'");
    expect(workflow).toMatch(/push:\n {4}branches: \['main'\]/);
  });

  it('publishes signed results and uploads SARIF to code scanning', () => {
    expect(workflow).toContain('publish_results: true');
    expect(workflow).toContain('github/codeql-action/upload-sarif@');
    expect(workflow).toContain('sarif_file: results.sarif');
  });

  it('declares every scope at the job level, since a job block replaces the top level', () => {
    expect(workflow).toContain('permissions: {}');
    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('security-events: write');
    expect(workflow).toContain('id-token: write');
  });

  it('never cancels an in-flight posture run, which has no successor until the next tick', () => {
    expect(workflow).toContain('cancel-in-progress: false');
  });

  it('shares the codeql-action pin with the security testing workflow', () => {
    const pinOf = (contents: string): string | undefined =>
      contents.match(/github\/codeql-action\/[a-z-]+@([0-9a-f]{40})/)?.[1];

    expect(pinOf(workflow)).toBe(pinOf(readWorkflow('security-testing.yml')));
  });
});

describe('binding YAML format gate (issue #161)', () => {
  const workflow = readWorkflow('yaml-formater.yml');
  const makefile = readRepoFile('Makefile');

  it('replaces the auto-format-and-commit no-op with a real check', () => {
    const directives = directivesOf(workflow);

    expect(directives).not.toContain('fmtya');
    expect(directives).toContain('--check');
    expect(directives).toContain('"**/*.{yml,yaml}"');
    expect(directives).toContain('--ignore-path .prettierignore');
  });

  // Prettier passes uniqueKeys: false, so it accepts duplicate mapping keys. Compose's own
  // loader is what rejects them, and it only helps if every combination the repo starts is
  // validated and the gate runs in `make lint` / CI_LINT_TARGETS.
  it('covers duplicate mapping keys through compose validation, which prettier cannot do', () => {
    const composeRecipe = makefile.match(/^lint-compose:.*\n((?:\t.*\n)+)/m)?.[1] ?? '';
    const configuredFiles = [
      'DOCKER_COMPOSE_DEV_FILE',
      'DOCKER_COMPOSE_TEST_FILE',
      'COMMON_HEALTHCHECKS_FILE',
      'DOCKER_COMPOSE_MEMLEAK_FILE',
    ];

    configuredFiles.forEach((variable) => expect(composeRecipe).toContain(`$(${variable})`));
    expect(composeRecipe.match(/config -q/g)).toHaveLength(5);

    expect(makefile).toMatch(/^lint: .*\blint-compose\b.* ## /m);
    expect(makefile).toMatch(/^CI_LINT_TARGETS\s+=.*\blint-compose\b/m);
  });

  it('keeps the workflow file name and the yamlfmt job identity', () => {
    expect(workflow).toContain('name: format yaml files');
    expect(workflow).toMatch(/^ {2}yamlfmt:$/m);
  });

  it('pins prettier to the version bun.lock resolves, so the YAML paths cannot disagree', () => {
    const pinned = workflow.match(/PRETTIER_VERSION: (\d+\.\d+\.\d+)/)?.[1];
    const resolved = readRepoFile('bun.lock').match(
      /"prettier": \["prettier@(\d+\.\d+\.\d+)"/
    )?.[1];

    expect(resolved).toBeDefined();
    expect(pinned).toBe(resolved);
  });

  it('brings YAML under `make format` and `make lint-prettier` as well', () => {
    expect(readRepoFile('Makefile')).toMatch(
      /^PRETTIER_FILE_GLOB\s+= "\*\*\/\*\.\{[^"]*,yml,yaml\}"$/m
    );
  });
});

describe('gate-policy pack release steps (#419)', () => {
  const workflow = readWorkflow('autorelease.yml');
  const steps = Array.from(workflow.matchAll(/^ {6}- name: (.+)$/gm), (match) => String(match[1]));
  const stepBody = (name: string): string => {
    const start = workflow.indexOf(`- name: ${name}\n`);
    const next = workflow.indexOf('\n      - name: ', start + 1);
    return workflow.slice(start, next === -1 ? undefined : next);
  };
  const strip = 'Strip the release token from origin';
  const stripRunsRightAfterChangelog = (names: string[]): boolean => {
    const position = names.indexOf(strip);

    return (
      position === names.indexOf('Conventional Changelog Action') + 1 &&
      position < names.indexOf('Pack the gate policies')
    );
  };
  const stripBodyResetsOrigin = (body: string): boolean =>
    body.includes('REPOSITORY: ${{ github.repository }}\n') &&
    body.includes('run: git remote set-url origin "https://github.com/${REPOSITORY}.git"\n') &&
    !/GH_TOKEN|generate_token|x-access-token/.test(body);
  const stripsTokenRightAfterChangelog = (names: string[]): boolean =>
    stripRunsRightAfterChangelog(names) && stripBodyResetsOrigin(stepBody(strip));

  it('resets origin right after the changelog action writes the token into it', () => {
    const moved = steps.filter((name) => name !== strip);
    moved.splice(moved.indexOf('Pack the gate policies') + 1, 0, strip);

    expect(stripsTokenRightAfterChangelog(steps)).toBe(true);
    expect(stripsTokenRightAfterChangelog(steps.filter((name) => name !== strip))).toBe(false);
    expect(stripsTokenRightAfterChangelog(moved)).toBe(false);
    expect(workflow.match(/\bgit push .*$/gm)).toEqual([
      'git push "$remote" "HEAD:${GITHUB_REF}" 2> "$push_log"; then',
      'git push "$remote" "refs/tags/${RELEASE_TAG}"',
    ]);
  });

  it('packs, attests and signs the gate policies after the image and tarball are signed', () => {
    expect(steps.slice(steps.indexOf('Sign the release tarball'))).toEqual([
      'Sign the release tarball',
      'Pack the gate policies',
      'Attach the gate-policy pack',
      'Attest the gate-policy pack',
      'Sign the gate-policy pack',
    ]);
  });

  it('packs without the release token and uploads with it in a step that runs no make', () => {
    const pack = stepBody('Pack the gate policies');
    const attach = stepBody('Attach the gate-policy pack');

    expect(pack).toMatch(/^ {10}make start-dev\n {10}make pack-gate-policies\n/m);
    expect(pack).not.toMatch(/\benv:|GH_TOKEN|generate_token/);
    expect(attach).toContain('GH_TOKEN: ${{ steps.generate_token.outputs.token }}');
    expect(attach).toContain('gh release upload "$RELEASE_TAG" "${packs[0]}" "${lists[0]}"');
    expect(attach).not.toMatch(/^ {10}make /m);
  });

  it('attests the pack and uploads its Sigstore bundle beside it', () => {
    const sign = stepBody('Sign the gate-policy pack');
    const signAt = sign.indexOf('cosign sign-blob --yes --bundle "$bundle" "${packs[0]}"');

    expect(stepBody('Attest the gate-policy pack')).toMatch(
      /uses: actions\/attest-build-provenance@[0-9a-f]{40} # v\d+\.\d+\.\d+\n/
    );
    expect(stepBody('Attest the gate-policy pack')).toContain(
      "subject-path: 'release/crm-gate-policies-*.tgz'"
    );
    expect(sign).toContain('bundle="${packs[0]}.sigstore.json"');
    expect(signAt).toBeGreaterThan(-1);
    expect(sign.indexOf('gh release upload "$RELEASE_TAG" "$bundle"')).toBeGreaterThan(signAt);
  });
});

describe('pack-gate-policies recipe (#419)', () => {
  const temporary: string[] = [];
  const version = (JSON.parse(readRepoFile('package.json')) as { version: string }).version;

  afterAll(() => temporary.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

  const tempDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-gate-policies-'));
    temporary.push(dir);
    return dir;
  };

  const writeScript = (file: string, body: string): string => {
    fs.writeFileSync(file, `#!/bin/sh\n${body}`, { mode: 0o755 });
    return file;
  };

  const fakePacker = (dir: string): string =>
    writeScript(
      path.join(dir, 'fake-node'),
      [
        `[ "$1" = -e ] && { printf '%s\\n' "$2" >> "${path.join(dir, 'node-e.log')}"; ` +
          `exec "${process.execPath}" "$@"; }`,
        'eval "out=\\${$#}"',
        'if [ ! -d "$(dirname "$out")" ]; then',
        '  echo "the packer ran before the host created the release directory" >&2',
        '  exit 1',
        'fi',
        'mkdir -p "$out/config"',
        'printf \'policy\\n\' > "$out/config/a.json"',
        '',
      ].join('\n')
    );

  const toolsWithoutSha256sum = (dir: string): string => {
    const tools = path.join(dir, 'tools');
    fs.mkdirSync(tools);
    const found = new Map<string, string>();
    [path.dirname(process.execPath), '/usr/local/bin', '/usr/bin', '/bin']
      .filter((folder) => fs.existsSync(folder))
      .flatMap((folder) => fs.readdirSync(folder).map((name) => [name, path.join(folder, name)]))
      .filter(
        ([name]) => !['sha256sum', 'shasum'].includes(String(name)) && !found.has(String(name))
      )
      .forEach(([name, tool]) => found.set(String(name), String(tool)));
    found.forEach((tool, name) => fs.symlinkSync(tool, path.join(tools, name)));
    writeScript(
      path.join(tools, 'shasum'),
      `printf '%s\\n' "$*" >> "${path.join(dir, 'shasum.log')}"\n` +
        'shift 2\nfor file in "$@"; do printf \'%064d  %s\\n\' 0 "$file"; done\n'
    );
    return tools;
  };

  const pack = (dir: string, pathValue: string): { status: number | null; stderr: string } => {
    const run = spawnSync(
      'make',
      [
        '-s',
        '-C',
        repoRoot,
        'pack-gate-policies',
        `GATE_POLICY_NODE=${fakePacker(dir)}`,
        `RELEASE_DIR=${path.join(dir, 'release')}`,
      ],
      { encoding: 'utf8', env: { ...process.env, PATH: pathValue } }
    );
    return { status: run.status, stderr: run.stderr };
  };

  const listOf = (dir: string): string =>
    fs.readFileSync(path.join(dir, 'release', `crm-gate-policies-${version}.sha256`), 'utf8');

  it('creates the release directory on the host before the packer runs in the container', () => {
    const dir = tempDir();

    expect(pack(dir, String(process.env.PATH))).toMatchObject({ status: 0 });
    expect(listOf(dir)).toMatch(/^[0-9a-f]{64} {2}config\/a\.json\n$/);
    expect(fs.existsSync(path.join(dir, 'release', `crm-gate-policies-${version}.tgz`))).toBe(true);
  });

  it('clears a stale pack directory through the packer runtime before packing', () => {
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, 'release', 'gate-policies'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'release', 'gate-policies', 'stale.txt'), 'stale\n');

    expect(pack(dir, String(process.env.PATH))).toMatchObject({ status: 0 });
    expect(listOf(dir)).not.toContain('stale.txt');
    expect(fs.readFileSync(path.join(dir, 'node-e.log'), 'utf8')).toContain(
      `rmSync('${path.join(dir, 'release', 'gate-policies')}'`
    );
  });

  it('hashes with shasum -a 256 where sha256sum is not installed', () => {
    const dir = tempDir();
    const tools = toolsWithoutSha256sum(dir);

    expect(pack(dir, tools)).toMatchObject({ status: 0 });
    expect(listOf(dir)).toBe(`${'0'.repeat(64)}  config/a.json\n`);
    expect(fs.readFileSync(path.join(dir, 'shasum.log'), 'utf8')).toBe('-a 256 config/a.json\n');
  });
});
