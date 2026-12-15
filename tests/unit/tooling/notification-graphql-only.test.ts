// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(__dirname, '..', '..', '..');

const SOURCE = 'src';
const FEATURE = 'src/modules/notifications/features/notifications';
const CLIENT = `${FEATURE}/utils/broadcast-event-client.ts`;
const README = `${FEATURE}/README.md`;
const URL_BUILDER = `${FEATURE}/utils/broadcast-subscription-url.ts`;

const walk = (path: string): string[] =>
  readdirSync(join(root, path), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(`${path}/${entry.name}`) : [`${path}/${entry.name}`]
  );

const tracked = (path: string): string[] =>
  execFileSync(
    'git',
    [
      '-c',
      `safe.directory=${root}`,
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      path,
    ],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }
  )
    .split('\0')
    .filter((file) => file !== '')
    .filter((file) => lstatSync(join(root, file), { throwIfNoEntry: false }) !== undefined);

const listed = (path: string): string[] =>
  lstatSync(join(root, '.git'), { throwIfNoEntry: false }) === undefined
    ? walk(path)
    : tracked(path);

const isScript = (file: string): boolean => /\.tsx?$/u.test(file);

const textOf = (file: string): string => readFileSync(join(root, file), 'utf8');

const everything = listed(SOURCE);
const featureCode = listed(FEATURE).filter(isScript);

const apiLiterals = (file: string): string[] =>
  [...textOf(file).matchAll(/(['"`])([^'"`\r\n]*\/api\/[^'"`\r\n]*)\1/gu)].map(
    ([, , literal]) => `${file}: ${literal}`
  );

describe('the notification feature speaks GraphQL only (T-GQL)', () => {
  it('lists non-empty sets that hold the files the checks are about', () => {
    expect(everything.length).toBeGreaterThan(0);
    expect(featureCode.length).toBeGreaterThan(0);
    expect(everything).toContain(CLIENT);
    expect(everything).toContain(README);
    expect(featureCode).toContain(CLIENT);
  });

  it('names /api/events in no file under src, Markdown included', () => {
    const offenders = everything.filter((file) => textOf(file).includes('/api/events'));

    expect(offenders).toEqual([]);
  });

  it('holds exactly one /api/ string literal in the feature code, and it is /api/graphql', () => {
    const literals = featureCode.flatMap(apiLiterals);

    expect(literals).toEqual([`${URL_BUILDER}: /api/graphql`]);
  });

  it('uses no WebSocket in the feature code', () => {
    const offenders = featureCode.filter((file) => textOf(file).includes('WebSocket'));

    expect(offenders).toEqual([]);
  });
});
