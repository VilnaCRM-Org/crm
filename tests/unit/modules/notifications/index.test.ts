// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..', '..');
const SELF = relative(root, __filename);

const MODULE_TEST_ROOTS = [
  'tests/unit/modules/notifications',
  'tests/integration/modules/notifications',
  'tests/e2e/modules/notifications',
];

const CONFIG_TESTS = [
  'tests/unit/config/notification-tokens.test.ts',
  'tests/unit/config/notifications-module-composition-root.test.ts',
];

const COMPOSED_TEST = 'tests/unit/routes/notification-shell.composed.test.tsx';

const USER_MODULE_TIES = ['@auth', 'modules/user/', 'features/settings'];

const walk = (path: string): string[] =>
  readdirSync(join(root, path), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(`${path}/${entry.name}`) : [`${path}/${entry.name}`]
  );

const movedTests = (): string[] => [
  ...MODULE_TEST_ROOTS.flatMap(walk).filter((file) => file !== SELF),
  ...CONFIG_TESTS,
];

const tiesIn = (file: string): string[] => {
  const text = readFileSync(join(root, file), 'utf8');

  return USER_MODULE_TIES.filter((tie) => text.includes(tie)).map((tie) => `${file}: ${tie}`);
};

describe('notifications module barrel', () => {
  it('exports types only', async () => {
    const barrel = await import('@/modules/notifications');

    expect(Object.keys(barrel)).toEqual([]);
  });
});

describe('notifications tests stay free of the user module', () => {
  it('reads all 39 moved test files: 37 under the module and the two config tests', () => {
    const files = movedTests();

    expect(files).toHaveLength(39);
    expect(files.filter((file) => file.startsWith('tests/unit/config/'))).toEqual(CONFIG_TESTS);
  });

  it('finds no user-module tie in the moved tests or the composed shell test', () => {
    const ties = [...movedTests(), COMPOSED_TEST].flatMap(tiesIn);

    expect(ties).toEqual([]);
  });

  it('would report a tie the scan meets', () => {
    expect(tiesIn(SELF)).toEqual(USER_MODULE_TIES.map((tie) => `${SELF}: ${tie}`));
  });
});
