/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

const workflowsDir = path.resolve(__dirname, '..', '..', '..', '.github', 'workflows');
const readWorkflow = (file: string): string =>
  fs.readFileSync(path.join(workflowsDir, file), 'utf8');

const CALLED = new RegExp(
  '^VilnaCRM-Org/bootstrap-infrastructure/[.]github/workflows/service-ci[.]yml@[0-9a-f]{40}$'
);

const text = readWorkflow('service-ci.yml');
const code = text.replace(/^\s*#.*$/gm, '');

// The trigger gives a run of a fork the rights of `main`, so the whole file is compared: a new job,
// a checkout, a run step or a secret must fail here, because zizmor no longer reports it.
describe('the caller of the release check (issue #417)', () => {
  it('only calls the org workflow, with read rights, and runs nothing itself', () => {
    expect(parse(text)).toEqual({
      name: 'service-ci',
      on: {
        pull_request_target: {
          branches: ['main'],
          types: ['opened', 'synchronize', 'reopened', 'edited'],
        },
      },
      permissions: {},
      jobs: {
        release: {
          permissions: { contents: 'read', 'pull-requests': 'read' },
          uses: expect.stringMatching(CALLED),
        },
      },
    });
    expect(code).not.toMatch(/checkout|\brun:|\bsteps:|secrets|\$\{\{/);
  });

  it('is the only workflow with this trigger and the only one with a zizmor exception', () => {
    const files = fs.readdirSync(workflowsDir).filter((file) => /\.ya?ml$/.test(file));
    const having = (pattern: RegExp): string[] =>
      files.filter((file) => pattern.test(readWorkflow(file)));

    expect(having(/^[^#\n]*\bpull_request_target\b/m)).toEqual(['service-ci.yml']);
    expect(having(/zizmor:\s*ignore/)).toEqual(['service-ci.yml']);
    const exceptions = text.match(/zizmor:\s*ignore[^\n\]]*\]?/g);

    expect(exceptions).toEqual(['zizmor: ignore[dangerous-triggers]']);
  });
});
