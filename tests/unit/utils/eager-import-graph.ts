import fs from 'fs';
import path from 'path';

import { PLATFORM_SPECIFIER, PlatformStagingAliasReader } from '@scripts/platform-staging-aliases';

export const projectRoot = path.resolve(__dirname, '..', '..', '..');
const PLATFORM_EXPORTS = new PlatformStagingAliasReader(projectRoot).exportsMap();

const platformTarget = (importer: string, specifier: string): string => {
  const target = PLATFORM_EXPORTS[`./${specifier.slice(PLATFORM_SPECIFIER.length + 1)}`];
  if (target === undefined) throw new Error(`Unresolved platform key ${specifier} in ${importer}`);
  return `src/platform/${target.slice(2)}`;
};

export const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');

// Static value-level module edges only: `import type` and an all-`type` specifier list are
// erased, and `import()` is a chunk boundary.
const TYPE_ONLY_SPECIFIERS = /^\{\s*type\s[^,}]+(?:,\s*type\s[^,}]+)*,?\s*\}$/;

export const staticImportsOf = (source: string): string[] =>
  [...source.matchAll(/^(?:import|export)\s+(?!type\s)(?:([^'";]*?)\s+from\s+)?'([^']+)';$/gms)]
    .filter((match) => !TYPE_ONLY_SPECIFIERS.test((match[1] ?? '').trim()))
    .map((match) => match[2] ?? '');

const MODULE_EXTENSIONS = ['.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js'];

const resolveLocalModule = (importer: string, specifier: string): string | null => {
  if (specifier.startsWith(`${PLATFORM_SPECIFIER}/`)) return platformTarget(importer, specifier);
  const aliased = specifier
    .replace(/^@auth\//, 'src/modules/user/features/auth/')
    .replace(/^@\//, 'src/');
  const isLocal = aliased.startsWith('src/') || specifier.startsWith('.');
  if (!isLocal || /\.(css|json|svg)$/.test(aliased)) return null;
  const base = specifier.startsWith('.') ? path.join(path.dirname(importer), specifier) : aliased;
  const found = MODULE_EXTENSIONS.map((extension) => `${base}${extension}`).find((candidate) =>
    fs.existsSync(path.join(projectRoot, candidate))
  );
  if (!found) throw new Error(`Unresolved eager import ${specifier} in ${importer}`);
  return found;
};

export interface EagerGraph {
  readonly files: ReadonlySet<string>;
  readonly muiEdges: readonly string[];
}

export const eagerGraphOf = (
  entry: string,
  read: (file: string) => string = readFile
): EagerGraph => {
  const files = new Set<string>();
  const muiEdges: string[] = [];
  const pending = [entry];

  while (pending.length > 0) {
    const file = pending.pop() ?? '';
    if (!files.has(file)) {
      files.add(file);
      for (const specifier of staticImportsOf(read(file))) {
        const local = resolveLocalModule(file, specifier);
        if (local) pending.push(local);
        else if (specifier.startsWith('@mui/')) muiEdges.push(`${file} -> ${specifier}`);
      }
    }
  }

  return { files, muiEdges };
};
