import fs from 'fs';
import os from 'os';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

new PlatformBoundGroupSuite('di-collaborator-gate').describe();

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const INJECTABLE_DECORATOR = /(^|[^\w$.])@injectable\s*\(/;

const filesUnder = (root: string, dir = ''): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const child = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(root, child) : [child];
  });

const ALIASES: ReadonlyArray<readonly [string, string]> = [['@/platform/', 'src/']];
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

const allowlistedBarrels = (patterns: string[], root: string): string[] => {
  const matchers = patterns.map((pattern) => new RegExp(pattern));
  return filesUnder(root, 'src').filter((file) => matchers.some((matcher) => matcher.test(file)));
};

const injectableBarrels = (patterns: string[], root: string): string[] =>
  allowlistedBarrels(patterns, root).filter((barrel) => exposesInjectable(root, barrel));

describe('di-collaborator-gate: allowlisted barrels expose no @injectable() class', () => {
  const paths = require(path.join(repoRoot, 'config/di-collaborator-paths.js')) as {
    ALLOWED_TARGET_LOCATIONS: Record<string, { path: string | string[] }>;
  };
  const publicBarrels = [paths.ALLOWED_TARGET_LOCATIONS['public-barrels']?.path ?? []].flat();

  it('allowlists the api-errors barrel and no infra barrel', () => {
    expect(allowlistedBarrels(publicBarrels, repoRoot)).toEqual(['src/lib/api-errors/index.ts']);
  });

  it('lets no allowlisted barrel re-export an @injectable() class', () => {
    expect(injectableBarrels(publicBarrels, repoRoot)).toEqual([]);
  });

  describe('the purity scan', () => {
    const SERVICE =
      "import { injectable } from 'tsyringe';\n@injectable()\nexport class Probe {}\n";
    const PATTERNS = ['^src/lib/[^/]+/index[.]ts$'];

    const scan = (files: Record<string, string>): string[] => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'di-barrel-purity-'));
      try {
        Object.entries(files).forEach(([file, text]) => {
          fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
          fs.writeFileSync(path.join(root, file), text);
        });
        return injectableBarrels(PATTERNS, root);
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    };

    it.each([
      ['a star re-export', "export * from './probe-service';\n"],
      ['a multi-line named re-export', "export {\n  Probe,\n} from './probe-service';\n"],
      ['a re-export through a nested barrel', "export * from './inner';\n"],
      ['a local re-export', "import { Probe } from './probe-service';\nexport { Probe };\n"],
      [
        'a renamed local re-export',
        "import { Probe as P } from './probe-service';\nexport { P };\n",
      ],
      ['a default re-export', "import Probe from './probe-service';\nexport default Probe;\n"],
      ['a re-export after comments', "/* api */\n// barrel\nexport * from './probe-service';\n"],
      ['an aliased re-export', "export * from '@/platform/lib/probe/probe-service';\n"],
    ])('flags %s of an @injectable() class', (_name, barrel) => {
      expect(
        scan({
          'src/lib/probe/index.ts': barrel,
          'src/lib/probe/probe-service.ts': SERVICE,
          'src/lib/probe/inner/index.ts': "export { Probe } from '../probe-service';\n",
        })
      ).toEqual(['src/lib/probe/index.ts']);
    });

    it('fails on a re-export source it cannot resolve, naming the barrel', () => {
      expect(() => scan({ 'src/lib/probe/index.ts': "export * from './missing';\n" })).toThrow(
        'Unresolved re-export source ./missing in src/lib/probe/index.ts'
      );
    });

    it('leaves a type-only re-export and a data barrel alone', () => {
      expect(
        scan({
          'src/lib/probe/index.ts':
            "export type * from './probe-service';\nexport { ProbeCodes } from './probe-codes';\n",
          'src/lib/probe/probe-service.ts': SERVICE,
          'src/lib/probe/probe-codes.ts': "export const ProbeCodes = { A: 'a' } as const;\n",
        })
      ).toEqual([]);
    });
  });
});
