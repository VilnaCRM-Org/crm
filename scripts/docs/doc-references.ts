import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import type { CommandReferencePolicy, DocsScanPolicy, DocsViolation } from './docs-policy';
import { fencedBlocks, listMarkdownFiles, stripFencedBlocks, toRepoPath } from './markdown';

// A rule may declare several targets before the colon (`a b c: deps`), and each is invocable.
// Anchored at column zero: recipe lines start with a tab, and matching them would register
// fragments of shell commands ("curl", "http") as callable targets.
const MAKE_TARGET_DEFINITION = /^([A-Za-z0-9_.-]+(?:[ \t]+[A-Za-z0-9_.-]+)*)[ \t]*:(?!=)/;
const INLINE_CODE = /`([^`\n]+)`/g;
// Options and variable assignments precede the target; skip them so `make -C dir lint` and
// `make ENV=dev test-e2e` resolve to `lint` and `test-e2e` rather than to `-C` and `ENV=dev`.
const MAKE_INVOCATION = /(?:^|[\s;&|(])make\s+(?:(?:-\S+|[A-Za-z0-9_]+=\S*)\s+)*([A-Za-z0-9_.-]+)/g;
// Deliberately does NOT skip leading flags. Which run-flags take a separate value is
// package-manager specific (`--filter my-app build`, `--env-file .env build`), so skipping them
// would capture the flag's value as the script name and report a script that was never
// referenced. A flagged invocation is captured as `--flag`, which `isNamedCommand` discards:
// the gate stays silent rather than raising a false failure.
const RUN_INVOCATION = /(?:^|[\s;&|(])(?:bun|npm|yarn|pnpm)\s+run\s+([A-Za-z0-9_.:-]+)/g;
const WILDCARD_INCLUDE = /^-?include[ \t]+\$\(wildcard[ \t]+([^)]+)\)/;

export const parseMakeTargets = (makefile: string): Set<string> => {
  const targets = new Set<string>();

  for (const line of makefile.split('\n')) {
    const match = MAKE_TARGET_DEFINITION.exec(line);
    for (const name of match?.[1]?.split(/\s+/) ?? []) {
      if (name !== '' && !name.startsWith('.')) {
        targets.add(name);
      }
    }
  }

  return targets;
};

const GLOB_TOKEN = /\*|\?|\[([!^]?)([^\]/]+)\]|[.+^${}()|[\]\\]/g;

const CLASS_ITEM = /(.)-(.)|./g;

const classLiteral = (character: string): string => character.replace(/[\\[\]^-]/g, '\\$&');

const classItem = (item: string, start?: string, end?: string): string => {
  if (start === undefined || end === undefined) return classLiteral(item);
  return start > end ? '' : `${classLiteral(start)}-${classLiteral(end)}`;
};

const globToken = (token: string, negation?: string, members?: string): string => {
  if (token === '*') return '[^/]*';
  if (token === '?') return '[^/]';
  if (members === undefined) return `\\${token}`;
  const items = members.replace(CLASS_ITEM, (item: string, start?: string, end?: string) =>
    classItem(item, start, end)
  );
  return `[${negation === '' ? '' : '^'}${items}]`;
};

const globMatcher = (pattern: string): RegExp =>
  new RegExp(
    `^${pattern.replace(GLOB_TOKEN, (token: string, negation?: string, members?: string) =>
      globToken(token, negation, members)
    )}$`
  );

const expandWildcard = (root: string, pattern: string): string[] => {
  const folder = join(root, dirname(pattern));
  if (!existsSync(folder)) return [];
  const matcher = globMatcher(basename(pattern));
  return readdirSync(folder)
    .filter((name) => matcher.test(name))
    .sort()
    .map((name) => join(folder, name));
};

export const readMakeTargets = (root: string, makefile: string): Set<string> => {
  const text = readFileSync(join(root, makefile), 'utf8');
  const included = text
    .split('\n')
    .flatMap((line) => WILDCARD_INCLUDE.exec(line)?.[1]?.trim().split(/\s+/) ?? [])
    .flatMap((pattern) => expandWildcard(root, pattern));
  return new Set(
    [text, ...included.map((file) => readFileSync(file, 'utf8'))].flatMap((source) => [
      ...parseMakeTargets(source),
    ])
  );
};

export const parsePackageScripts = (manifest: string): Set<string> => {
  const parsed = JSON.parse(manifest) as { scripts?: Record<string, unknown> };
  return new Set(Object.keys(parsed.scripts ?? {}));
};

/** Only code spans and fenced blocks are treated as commands, so prose ("make sure") is safe. */
export const extractCommandText = (markdown: string): string[] => {
  const segments = fencedBlocks(markdown);

  for (const line of stripFencedBlocks(markdown)) {
    for (const match of line.matchAll(INLINE_CODE)) {
      if (match[1]) {
        segments.push(match[1]);
      }
    }
  }

  return segments;
};

/**
 * `make ...` in a guide is a placeholder, not a target; a real name has an alphanumeric.
 * `make -C dir lint` and `make FOO=bar lint` name an option and a variable, neither of which is
 * a target, so treating them as one would report a documented command as broken.
 */
const isNamedCommand = (token: string): boolean =>
  /[A-Za-z0-9]/.test(token) && !token.startsWith('-') && !token.includes('=');

const collect = (segments: readonly string[], pattern: RegExp): Set<string> => {
  const found = new Set<string>();

  for (const segment of segments) {
    for (const match of ` ${segment}`.matchAll(new RegExp(pattern.source, pattern.flags))) {
      if (match[1] && isNamedCommand(match[1])) {
        found.add(match[1]);
      }
    }
  }

  return found;
};

/**
 * Documentation must not promise commands the repository does not have — the README's
 * `doc` / API-Extractor instruction was exactly this failure (issue #122).
 */
export const checkDocReferences = (
  root: string,
  scan: DocsScanPolicy,
  policy: CommandReferencePolicy,
  tracked?: readonly string[]
): DocsViolation[] => {
  const makefilePath = join(root, policy.makefile);
  const manifestPath = join(root, policy.packageJson);

  if (!existsSync(makefilePath) || !existsSync(manifestPath)) {
    throw new Error(
      `docs-policy commandReferences: "${policy.makefile}" and "${policy.packageJson}" must ` +
        'both exist. Refusing to run with an unenforced command-reference gate.'
    );
  }

  const targets = readMakeTargets(root, policy.makefile);
  const scripts = parsePackageScripts(readFileSync(manifestPath, 'utf8'));

  return listMarkdownFiles(root, scan, tracked).flatMap<DocsViolation>((file) => {
    const segments = extractCommandText(readFileSync(file, 'utf8'));
    const subject = toRepoPath(root, file);

    const unknownTargets = [...collect(segments, MAKE_INVOCATION)]
      .filter((target) => !targets.has(target))
      .sort((a, b) => a.localeCompare(b))
      .map<DocsViolation>((target) => ({
        rule: 'unknown-make-target',
        subject,
        message: `references \`make ${target}\`, which is not a target in ${policy.makefile}`,
      }));

    const unknownScripts = [...collect(segments, RUN_INVOCATION)]
      .filter((script) => !scripts.has(script))
      .sort((a, b) => a.localeCompare(b))
      .map<DocsViolation>((script) => ({
        rule: 'unknown-package-script',
        subject,
        message: `references the \`${script}\` script, which ${policy.packageJson} does not define`,
      }));

    return [...unknownTargets, ...unknownScripts];
  });
};
