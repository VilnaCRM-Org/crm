// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';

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

const MODULE_SOURCE_ROOT = 'src/modules/notifications';

const USER_STORY =
  'src/modules/user/features/settings/components/user-menu/user-menu-slot.stories.tsx';

const SCANNED_ROOTS = ['tests/', '.storybook/'];

const IMPORT_ALIASES: readonly (readonly [string, string])[] = [
  ['@tests/', 'tests/'],
  ['@stories/', '.storybook/'],
];

const USER_MODULE_TIES = ['@auth', '@/modules/user', 'modules/user/', 'features/settings'];

const walk = (path: string): string[] =>
  readdirSync(join(root, path), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(`${path}/${entry.name}`) : [`${path}/${entry.name}`]
  );

const movedTests = (): string[] => [
  ...MODULE_TEST_ROOTS.flatMap(walk).filter((file) => file !== SELF),
  ...CONFIG_TESTS,
];

const moduleStories = (): string[] =>
  walk(MODULE_SOURCE_ROOT).filter((file) => file.endsWith('.stories.tsx'));

const IMPORT_SPECIFIER = /(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g;

const SUFFIXES = ['', '.ts', '.tsx', '.js', '.json', '/index.ts', '/index.tsx'];

const isFile = (path: string): boolean =>
  existsSync(join(root, path)) && statSync(join(root, path)).isFile();

const isScanned = (path: string): boolean =>
  SCANNED_ROOTS.some((scanned) => path.startsWith(scanned));

const resolveTestImport = (file: string, specifier: string): string | undefined => {
  const alias = IMPORT_ALIASES.find(([prefix]) => specifier.startsWith(prefix));
  const base =
    alias !== undefined
      ? `${alias[1]}${specifier.slice(alias[0].length)}`
      : specifier.startsWith('.')
        ? normalize(join(dirname(file), specifier))
        : undefined;

  return base === undefined
    ? undefined
    : SUFFIXES.map((suffix) => `${base}${suffix}`).find(
        (candidate) => isScanned(candidate) && isFile(candidate)
      );
};

const testImportsOf = (file: string): string[] =>
  [...readFileSync(join(root, file), 'utf8').matchAll(IMPORT_SPECIFIER)].flatMap((match) => {
    const resolved = resolveTestImport(file, match[1] ?? '');

    return resolved === undefined ? [] : [resolved];
  });

const withTestHelpers = (files: readonly string[]): string[] => {
  const reached = new Set(files);
  const queue = [...files];

  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    testImportsOf(file)
      .filter((helper) => !reached.has(helper))
      .forEach((helper) => {
        reached.add(helper);
        queue.push(helper);
      });
  }

  return [...reached];
};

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
  it('reads all 59 moved test files: 57 under the module and the two config tests', () => {
    const files = movedTests();

    expect(files).toHaveLength(59);
    expect(files.filter((file) => file.startsWith('tests/unit/config/'))).toEqual(CONFIG_TESTS);
  });

  it('finds no user-module tie in the moved tests, the composed test or their helpers', () => {
    const ties = withTestHelpers([...movedTests(), COMPOSED_TEST]).flatMap(tiesIn);

    expect(ties).toEqual([]);
  });

  it('follows @tests and relative helper imports transitively', () => {
    const reached = withTestHelpers(['tests/utils/reset-client-stores.ts']);

    expect(reached).toContain('tests/utils/reset-shell-platform-stores.ts');
    expect(withTestHelpers(['tests/unit/utils/create-settings-locale-i18n.ts'])).toEqual(
      expect.arrayContaining([
        'tests/unit/utils/add-test-catalog.ts',
        'tests/unit/utils/create-locale-i18n.ts',
      ])
    );
  });

  it('would report a tie hidden in a helper', () => {
    const ties = withTestHelpers(['tests/utils/reset-shell-platform-stores.ts']).flatMap(tiesIn);
    const hidden = withTestHelpers(['tests/utils/reset-client-stores.ts']).flatMap(tiesIn);

    expect(ties).toEqual([]);
    expect(hidden).toEqual(
      expect.arrayContaining([
        'tests/utils/reset-client-stores.ts: @auth',
        'tests/utils/reset-client-stores.ts: modules/user/',
      ])
    );
  });

  it('reads all 9 notifications stories', () => {
    expect(moduleStories()).toHaveLength(9);
  });

  it('finds no user-module tie in the module stories or the Storybook files they reach', () => {
    const reached = withTestHelpers(moduleStories());

    expect(reached).toEqual(
      expect.arrayContaining([
        '.storybook/bell-notice-stage.tsx',
        '.storybook/notification-story-decorators.tsx',
        '.storybook/router-decorators.tsx',
        '.storybook/story-callbacks.ts',
        '.storybook/wait-for-text.ts',
      ])
    );
    expect(reached).not.toContain('.storybook/current-user-decorators.tsx');
    expect(reached.flatMap(tiesIn)).toEqual([]);
  });

  it('follows @stories and relative Storybook imports to a user-module tie', () => {
    const reached = withTestHelpers([USER_STORY]);

    expect(reached).toEqual(
      expect.arrayContaining([
        '.storybook/current-user-decorators.tsx',
        '.storybook/profile-provider-decorators.tsx',
        '.storybook/router-decorators.tsx',
      ])
    );
    expect(reached.flatMap(tiesIn)).toEqual(
      expect.arrayContaining([
        '.storybook/profile-provider-decorators.tsx: @/modules/user',
        '.storybook/profile-provider-decorators.tsx: features/settings',
      ])
    );
  });

  it('would report a tie the scan meets', () => {
    expect(tiesIn(SELF)).toEqual(USER_MODULE_TIES.map((tie) => `${SELF}: ${tie}`));
  });
});
