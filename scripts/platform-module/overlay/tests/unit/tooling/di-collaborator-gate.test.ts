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
    ])('flags %s of an @injectable() class', (_name, barrel) => {
      expect(
        scan({
          'src/lib/probe/index.ts': barrel,
          'src/lib/probe/probe-service.ts': SERVICE,
          'src/lib/probe/inner/index.ts': "export { Probe } from '../probe-service';\n",
        })
      ).toEqual(['src/lib/probe/index.ts']);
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
