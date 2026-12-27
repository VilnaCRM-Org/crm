/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

import { parse } from 'yaml';

const file = path.resolve(__dirname, '../../../.github/workflows/service-diff.yml');

const CALLED = new RegExp(
  '^VilnaCRM-Org/bootstrap-infrastructure/[.]github/workflows/service-diff[.]yml@[0-9a-f]{40}$'
);

// The called workflow runs helm on files of the pull request, so the whole file is compared: a new
// trigger, a secret or a wider permission must fail here.
describe('the caller of the manifest diff (platform story S36.28)', () => {
  it('only calls the org workflow, for changes of the chart, and may write one comment', () => {
    expect(parse(fs.readFileSync(file, 'utf8'))).toEqual({
      name: 'service-diff',
      on: {
        pull_request: {
          branches: ['main'],
          paths: ['deploy/chart/**', '.github/workflows/service-diff.yml'],
        },
      },
      permissions: {},
      concurrency: {
        group: '${{ github.workflow }}-${{ github.event.pull_request.number }}',
        'cancel-in-progress': true,
      },
      jobs: {
        manifests: {
          permissions: { contents: 'read', 'pull-requests': 'write' },
          uses: expect.stringMatching(CALLED),
        },
      },
    });
  });
});
