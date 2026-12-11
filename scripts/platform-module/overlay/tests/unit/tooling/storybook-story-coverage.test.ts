import fs from 'fs';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const srcRoot = path.join(repoRoot, 'src');
const PLATFORM_SPECIFIER = '@vilnacrm/platform-module/';

const EXEMPT: Readonly<Record<string, string>> = {
  'src/lib/theme/mui-theme-shell.tsx': 'theme provider shell for the lazy chunks',
  'src/components/render-with-theme.tsx': 'helper function, not a component',
};

const SOURCE_EXPORTS = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'config/source-exports.json'), 'utf-8')
) as Record<string, string>;

const toPosix = (filePath: string): string =>
  path.relative(repoRoot, filePath).split(path.sep).join('/');

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [toPosix(fullPath)];
  });

const sourceFiles = walk(srcRoot);
const storyFiles = sourceFiles.filter((file) => file.endsWith('.stories.tsx'));
const componentFiles = sourceFiles.filter(
  (file) =>
    file.endsWith('.tsx') &&
    !file.endsWith('.stories.tsx') &&
    !file.endsWith('.test.tsx') &&
    !file.includes('/types/')
);

const resolveSpecifier = (storyFile: string, specifier: string): string | null => {
  if (specifier.startsWith('.')) {
    return path.posix.join(path.posix.dirname(storyFile), specifier);
  }
  if (!specifier.startsWith(PLATFORM_SPECIFIER)) return null;
  const target = SOURCE_EXPORTS[`./${specifier.slice(PLATFORM_SPECIFIER.length)}`];
  return target === undefined ? null : target.slice(2).replace(/\.tsx?$/, '');
};

const isTypeOnlyBindings = (bindings: string): boolean => {
  const named = /\{([^}]*)\}/s.exec(bindings)?.[1];
  const hasDefault = bindings.replace(/\{[^}]*\}/s, '').replace(/[,\s]/g, '').length > 0;
  if (hasDefault || named === undefined) return false;
  const names = named
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  return names.length > 0 && names.every((name) => name.startsWith('type '));
};

const importedComponents = (storyFile: string, text: string): string[] => {
  const specifiers = [...text.matchAll(/^import\s(?!type\s)([^;]*?)from\s'([^']+)';/gms)]
    .filter((match) => !isTypeOnlyBindings(match[1] ?? ''))
    .map((match) => match[2] ?? '');
  return specifiers
    .map((specifier) => resolveSpecifier(storyFile, specifier))
    .filter((target): target is string => target !== null)
    .flatMap((target) => [`${target}.tsx`, `${target}/index.tsx`])
    .filter((candidate) => componentFiles.includes(candidate));
};

const readStory = (storyFile: string): string =>
  fs.readFileSync(path.join(repoRoot, storyFile), 'utf-8');

const covered = new Set(storyFiles.flatMap((file) => importedComponents(file, readStory(file))));

const storyTitle = (storyFile: string): string | undefined =>
  /^ {2}title:\s*'([^']+)'/m.exec(readStory(storyFile))?.[1];

new PlatformBoundGroupSuite('storybook-story-coverage').describe();

describe('every rendered component ships a Storybook story', () => {
  it('finds the component and story inventories', () => {
    expect(componentFiles.length).toBeGreaterThan(10);
    expect(storyFiles.length).toBeGreaterThan(10);
  });

  it('has a story for each component that is not exempt', () => {
    const missing = componentFiles.filter((file) => !covered.has(file) && !(file in EXEMPT));

    expect(missing).toEqual([]);
  });

  it('exempts only files that exist', () => {
    const stale = Object.keys(EXEMPT).filter((file) => !componentFiles.includes(file));

    expect(stale).toEqual([]);
  });

  it('never exempts a component that already has a story', () => {
    const redundant = Object.keys(EXEMPT).filter((file) => covered.has(file));

    expect(redundant).toEqual([]);
  });

  it('gives every exemption a reason', () => {
    const blank = Object.entries(EXEMPT).filter(([, reason]) => reason.trim().length < 20);

    expect(blank).toEqual([]);
  });

  it('gives every story file a unique sidebar title', () => {
    const titles = storyFiles.map(storyTitle);

    expect(titles).not.toContain(undefined);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('credits a component imported by a relative path or a platform key, not a type', () => {
    const story = 'src/components/seeded/seeded.stories.tsx';
    const boundary = 'src/components/error-boundary/ui-error-boundary.tsx';
    const relative = "'../error-boundary/ui-error-boundary'";
    const platformKey = "'@vilnacrm/platform-module/ui/error-boundary'";
    const credited = (line: string): string[] => importedComponents(story, `${line};`);

    expect(credited(`import B from ${relative}`)).toEqual([boundary]);
    expect(credited(`import B from ${platformKey}`)).toEqual([boundary]);
    expect(credited(`import { type B } from ${relative}`)).toEqual([]);
    expect(credited("import B from '@vilnacrm/platform-module/no-such-key'")).toEqual([]);
    expect(credited("import B from 'some-package'")).toEqual([]);
  });
});
