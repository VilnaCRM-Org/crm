/**
 * @jest-environment @stryker-mutator/jest-runner/jest-env/node
 */

import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const RETIRED = ['CONTINUOUS_DEPLOYMENT', 'aws-cf-cd', 'sandbox-crm'];
// Written by maintainers only. Remove a file from this list when it stops naming the old delivery.
const WAITING_FOR_A_MAINTAINER = ['AGENTS.md', 'CLAUDE.md', 'SECURITY.md'];
/** The gate that keeps the sandbox host out of a bundle has to spell it, and so does its test. */
const GUARDS = [
  'scripts/ci/check-auth-seed-gate.mjs',
  'tests/unit/scripts/check-auth-seed-gate.test.ts',
  'tests/unit/tooling/legacy-delivery-gone.test.ts',
];
const HISTORY = /^(?:specs\/|CHANGELOG\.md$)/;
const SKIPPED_DIRS = new Set([
  '.git',
  '.stryker-tmp',
  '.trivy-cache',
  'coverage',
  'dist',
  'node_modules',
  'out',
]);
const TEXT_NAMES = /(?:^|\/)(?:Makefile|[^/]*[Dd]ockerfile|\.env\.example)$/;
const TEXT_TYPES = /\.(?:bash|bats|cjs|css|html|js|json|md|mjs|mts|sh|snap|ts|tsv|tsx|ya?ml)$/;
const isText = (file: string): boolean => TEXT_NAMES.test(file) || TEXT_TYPES.test(file);

const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(repoRoot, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : walk(child);
    return entry.isFile() && isText(child) ? [child] : [];
  });

const mentioning = (): string[] =>
  walk('.')
    .filter((file) => !HISTORY.test(file) && !GUARDS.includes(file))
    .filter((file) => {
      const text = fs.readFileSync(path.join(repoRoot, file), 'utf8');
      return RETIRED.some((name) => text.includes(name));
    });

describe('the retired AWS delivery (issue #417)', () => {
  it('is named by no file but those that wait for a maintainer', () => {
    expect(
      mentioning()
        .filter((file) => !WAITING_FOR_A_MAINTAINER.includes(file))
        .sort()
    ).toEqual([]);
  });

  it('has no pull-request sandbox workflow', () => {
    const workflows = fs.readdirSync(path.join(repoRoot, '.github/workflows'));

    expect(workflows.filter((name) => name.includes('sandbox'))).toEqual([]);
  });
});
