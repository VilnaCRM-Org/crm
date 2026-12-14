import fs from 'fs';
import path from 'path';

const INJECTABLE_DECORATOR = /(^|[^\w$.])@injectable\s*\(/;

const filesUnder = (root: string, dir = ''): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(root, child) : [child];
  });

const ALIASES: ReadonlyArray<readonly [string, string]> = [['@/platform/', '']];
const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
const SPECIFIER = / from ['"]([^'"]+)['"]$/;
const CANDIDATE_SUFFIXES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

const statementsOf = (root: string, file: string): string[] =>
  fs
    .readFileSync(path.join(root, file), 'utf-8')
    .replace(COMMENTS, ' ')
    .replace(/\s+/g, ' ')
    .split(';')
    .map((statement) => statement.trim());

const sourcePath = (from: string, specifier: string): string | null => {
  if (specifier.startsWith('.')) return path.posix.join(path.posix.dirname(from), specifier);
  const alias = ALIASES.find(([prefix]) => specifier.startsWith(prefix));
  return alias ? alias[1] + specifier.slice(alias[0].length) : null;
};

const resolveSource = (root: string, from: string, specifier: string): string | null => {
  const base = sourcePath(from, specifier);
  if (base === null) return null;
  const found = CANDIDATE_SUFFIXES.map((suffix) => base + suffix).find(
    (candidate) =>
      fs.existsSync(path.join(root, candidate)) && fs.statSync(path.join(root, candidate)).isFile()
  );
  if (found === undefined) throw new Error(`Unresolved re-export source ${specifier} in ${from}`);
  return found;
};

const clauseNames = (clause: string): string[] =>
  clause
    .replace(/[{}]/g, ',')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '' && !part.startsWith('type '));

const importBindings = (statements: string[]): Map<string, string> =>
  new Map(
    statements
      .filter((statement) => /^import (?!type )/.test(statement))
      .flatMap((statement) => {
        const specifier = SPECIFIER.exec(statement)?.[1];
        if (specifier === undefined) return [];
        const clause = statement.slice('import '.length, statement.lastIndexOf(' from '));
        return clauseNames(clause).map(
          (name) => [name.split(/\s+as\s+/).pop() as string, specifier] as const
        );
      })
  );

const exportedLocals = (statement: string): string[] => {
  const named = /^export \{(.*)\}$/.exec(statement)?.[1];
  if (named !== undefined)
    return clauseNames(named).map((name) => name.split(/\s+as\s+/)[0] as string);
  const fallback = /^export default ([\w$]+)$/.exec(statement)?.[1];
  return fallback === undefined ? [] : [fallback];
};

const exportSpecifiers = (statements: string[]): string[] => {
  const bindings = importBindings(statements);
  return statements
    .filter((statement) => /^export (?!type )/.test(statement))
    .flatMap((statement) => {
      const direct = SPECIFIER.exec(statement)?.[1];
      if (direct !== undefined) return [direct];
      return exportedLocals(statement).flatMap((name) => bindings.get(name) ?? []);
    });
};

const valueReExportSources = (root: string, barrel: string): string[] =>
  exportSpecifiers(statementsOf(root, barrel))
    .map((specifier) => resolveSource(root, barrel, specifier))
    .filter((source): source is string => source !== null);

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
