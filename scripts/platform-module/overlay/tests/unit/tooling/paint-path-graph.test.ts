import fs from 'fs';
import os from 'os';
import path from 'path';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');
const PLATFORM_SPECIFIER = '@vilnacrm/platform-module';
const SOURCE_EXPORTS = 'config/source-exports.json';

const FORBIDDEN = [
  'tsyringe',
  'reflect-metadata',
  '@apollo/client',
  'zod',
  '@sentry/react',
  'web-vitals',
];

const PAINT_ROOTS = [
  'src/components/error-boundary/ui-error-boundary.tsx',
  'src/lib/error-reporting/boundary-error-reporter.ts',
  'src/lib/observability/observability-core.ts',
  'src/config/runtime-config/app-config-source.ts',
  'src/lib/di/container-provider.ts',
];

const ALIASES: ReadonlyArray<readonly [string, string]> = [['@/platform/', 'src/']];

const CANDIDATE_SUFFIXES = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

const FROM_SPECIFIER =
  /(?:^|\n)\s*(?:import|export)(?![\s(]*type\b)[^;'"]*?from\s*['"]([^'"]+)['"]/g;

const BARE_IMPORT = /(?:^|\n)\s*import\s+['"]([^'"]+)['"]/g;

interface StaticGraph {
  files: Set<string>;
  packages: Map<string, string[]>;
}

class StaticGraphWalker {
  private readonly exportsMap: Record<string, string>;

  constructor(private readonly root: string) {
    this.exportsMap = JSON.parse(
      fs.readFileSync(path.join(root, SOURCE_EXPORTS), 'utf8')
    ) as Record<string, string>;
  }

  public walk(entries: readonly string[]): StaticGraph {
    const files = new Set<string>();
    const packages = new Map<string, string[]>();
    const queue = [...entries];

    while (queue.length > 0) {
      const file = queue.shift() as string;
      if (files.has(file)) continue;
      files.add(file);

      for (const specifier of this.specifiersOf(file)) {
        const relative = this.aliasedPath(specifier, file);
        if (relative === null) {
          const name = this.packageOf(specifier);
          packages.set(name, [...(packages.get(name) ?? []), file]);
        } else {
          queue.push(this.resolveFile(relative, specifier, file));
        }
      }
    }

    return { files, packages };
  }

  public aliasedPath(specifier: string, importer: string): string | null {
    if (specifier.startsWith('.')) return path.join(path.dirname(importer), specifier);
    if (specifier.startsWith(`${PLATFORM_SPECIFIER}/`)) return this.platformPath(specifier);
    const alias = ALIASES.find(([prefix]) => specifier.startsWith(prefix));
    return alias ? alias[1] + specifier.slice(alias[0].length) : null;
  }

  private platformPath(specifier: string): string {
    const target = this.exportsMap[`./${specifier.slice(PLATFORM_SPECIFIER.length + 1)}`];
    if (target === undefined) throw new Error(`Unknown platform key ${specifier}`);
    return target.slice(2);
  }

  private packageOf(specifier: string): string {
    return specifier.startsWith('@')
      ? specifier.split('/').slice(0, 2).join('/')
      : (specifier.split('/')[0] as string);
  }

  private resolveFile(relative: string, specifier: string, importer: string): string {
    const found = CANDIDATE_SUFFIXES.map((suffix) => path.normalize(relative) + suffix).find(
      (candidate) =>
        fs.existsSync(path.join(this.root, candidate)) &&
        fs.statSync(path.join(this.root, candidate)).isFile()
    );
    if (found === undefined) throw new Error(`Unresolved import ${specifier} in ${importer}`);
    return found;
  }

  private specifiersOf(file: string): string[] {
    const source = fs.readFileSync(path.join(this.root, file), 'utf8');
    return [...source.matchAll(FROM_SPECIFIER), ...source.matchAll(BARE_IMPORT)]
      .map((match) => match[1])
      .filter((specifier): specifier is string => Boolean(specifier));
  }
}

const walkSource = (dir: string): string[] =>
  fs.readdirSync(path.join(repoRoot, dir), { withFileTypes: true }).flatMap((entry) => {
    const relative = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? walkSource(relative) : [relative];
  });

const componentRoots = (): string[] =>
  walkSource('src/components').filter(
    (file) =>
      /\.tsx?$/.test(file) &&
      !file.endsWith('.d.ts') &&
      !file.endsWith('.stories.tsx') &&
      !file.includes('/types/')
  );

new PlatformBoundGroupSuite('paint-path-graph').describe();

describe('platform paint-path import graph', () => {
  const walker = new StaticGraphWalker(repoRoot);
  const components = componentRoots();
  const graph = walker.walk([...PAINT_ROOTS, ...components]);
  const files = [...graph.files];

  it('walks every paint root and every shared component', () => {
    expect(components.length).toBeGreaterThan(10);
    PAINT_ROOTS.forEach((root) => {
      expect(graph.files.has(root)).toBe(true);
    });
    expect(graph.files.size).toBeGreaterThan(PAINT_ROOTS.length + components.length);
  });

  it('holds the DI container holder but no DI bridge or zod runtime config', () => {
    expect(graph.files.has('src/lib/di/container-provider.ts')).toBe(true);
    expect(files).not.toContain('src/hooks/use-service.ts');
    expect(files).not.toContain('src/config/runtime-config/app-config.ts');
    expect(files).not.toContain('src/config/runtime-config/app-config-schema.ts');
  });

  it('fails on a platform key the exports map does not declare', () => {
    expect(() =>
      walker.aliasedPath(`${PLATFORM_SPECIFIER}/no-such-key`, 'src/components/index.ts')
    ).toThrow(`Unknown platform key ${PLATFORM_SPECIFIER}/no-such-key`);
  });

  it.each(FORBIDDEN)('never statically imports %s', (packageName) => {
    expect(graph.packages.get(packageName) ?? []).toEqual([]);
  });
});

describe('notifications port import graph (#391)', () => {
  const graph = new StaticGraphWalker(repoRoot).walk([
    'src/features/notification-outlet/hooks/use-notifications.ts',
  ]);
  const files = [...graph.files];

  it('reaches the outlet store and its actions', () => {
    expect(
      graph.files.has('src/features/notification-outlet/stores/use-notification-outlet-store.ts')
    ).toBe(true);
    expect(
      graph.files.has('src/features/notification-outlet/stores/notification-outlet-actions.ts')
    ).toBe(true);
  });

  it.each(FORBIDDEN)('never statically imports %s', (packageName) => {
    expect(graph.packages.get(packageName) ?? []).toEqual([]);
  });

  it('reaches no DI bridge, composition root or runtime schema', () => {
    expect(files).not.toContain('src/hooks/use-service.ts');
    expect(files.filter((file) => file.startsWith('src/lib/di/'))).toEqual([]);
    expect(files.filter((file) => file.endsWith('/di.ts'))).toEqual([]);
    expect(files).not.toContain('src/config/runtime-config/app-config.ts');
    expect(files).not.toContain('src/config/runtime-config/app-config-schema.ts');
  });
});

describe('the static graph walker on a seeded tree', () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'paint-path-graph-'));
  const write = (file: string, text: string): void => {
    fs.mkdirSync(path.dirname(path.join(fixtureRoot, file)), { recursive: true });
    fs.writeFileSync(path.join(fixtureRoot, file), text);
  };

  beforeAll(() => {
    write(SOURCE_EXPORTS, JSON.stringify({ './leaf': './src/leaf.ts' }));
    write(
      'src/entry.tsx',
      [
        "import type { ZodType } from 'zod';",
        "import leaf from '@vilnacrm/platform-module/leaf';",
        "import './side-effect';",
        "const lazy = (): Promise<unknown> => import('@sentry/react');",
        'export default [leaf, lazy];',
        '',
      ].join('\n')
    );
    write('src/side-effect.ts', "import 'reflect-metadata';\nimport '@/platform/aliased';\n");
    write('src/aliased.ts', "import { z } from 'zod';\nexport default z;\n");
    write('src/broken.ts', "import missing from './missing';\nexport default missing;\n");
    write(
      'src/leaf.ts',
      "import {\n  injectable,\n} from 'tsyringe';\nexport default injectable;\n"
    );
  });

  afterAll(() => {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  });

  it('flags a static edge through a platform key, a bare import and a multiline list', () => {
    const graph = new StaticGraphWalker(fixtureRoot).walk(['src/entry.tsx']);

    expect([...graph.files].sort()).toEqual([
      'src/aliased.ts',
      'src/entry.tsx',
      'src/leaf.ts',
      'src/side-effect.ts',
    ]);
    expect(Object.fromEntries(graph.packages)).toEqual({
      tsyringe: ['src/leaf.ts'],
      'reflect-metadata': ['src/side-effect.ts'],
      zod: ['src/aliased.ts'],
    });
  });

  it('fails on a relative import it cannot resolve, naming the file', () => {
    expect(() => new StaticGraphWalker(fixtureRoot).walk(['src/broken.ts'])).toThrow(
      'Unresolved import ./missing in src/broken.ts'
    );
  });
});
