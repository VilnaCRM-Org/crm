import fs from 'fs';
import path from 'path';

const INJECTABLE_DECORATOR = /(^|[^\w$.])@injectable\s*\(/;

const filesUnder = (root: string, dir = ''): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(root, child) : [child];
  });

const resolveRelative = (root: string, from: string, specifier: string): string | undefined =>
  ['.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((extension) => path.posix.join(path.posix.dirname(from), specifier) + extension)
    .find((candidate) => fs.existsSync(path.join(root, candidate)));

const valueReExportSources = (root: string, barrel: string): string[] =>
  fs
    .readFileSync(path.join(root, barrel), 'utf-8')
    .replace(/\s+/g, ' ')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.startsWith('export ') && !statement.startsWith('export type '))
    .map((statement) => /from ['"](\.[^'"]+)['"]/.exec(statement)?.[1] ?? '')
    .filter(Boolean)
    .map((specifier) => resolveRelative(root, barrel, specifier))
    .filter((source): source is string => source !== undefined);

const exposesInjectable = (root: string, file: string, seen = new Set<string>()): boolean => {
  if (seen.has(file)) return false;
  seen.add(file);
  return (
    INJECTABLE_DECORATOR.test(fs.readFileSync(path.join(root, file), 'utf-8')) ||
    valueReExportSources(root, file).some((source) => exposesInjectable(root, source, seen))
  );
};

const publicBarrelFindings = (patterns: string[], platformRoot: string): string[] => {
  const matchers = patterns.map((pattern) => new RegExp(pattern));
  const barrels = filesUnder(platformRoot).filter((file) =>
    matchers.some((matcher) => matcher.test(`src/${file}`))
  );
  return [
    ...(barrels.length === 0 ? ['di-collaborator-paths public-barrels admits no barrel'] : []),
    ...barrels
      .filter((barrel) => exposesInjectable(platformRoot, barrel))
      .map(
        (barrel) =>
          `di-collaborator-paths public-barrels admits src/${barrel}, ` +
          'which re-exports an @injectable() class'
      ),
  ];
};

export default publicBarrelFindings;
