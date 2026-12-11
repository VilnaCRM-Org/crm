import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';

import {
  applyPlatformEntries,
  assertName,
  guardFreshKeys,
  guardPlatformAreaAnswers,
  loadModuleShape,
  platformAreaEntries,
  platformFeatureEntries,
  type PlatformEntries,
  type PlatformEntryFiles,
} from '../../plopfile';

const FILES: PlatformEntryFiles = {
  exports: 'src/platform/package.json',
  tsconfig: 'tsconfig.paths.json',
  readme: 'src/platform/README.md',
};

const refuse = (message: string, code: number): never => {
  process.stderr.write(`${message}\n`);
  process.exit(code);
};

const guard = (check: () => void): void => {
  try {
    check();
  } catch (error) {
    refuse(`apply-platform-scaffold: ${(error as Error).message}`, 1);
  }
};

const [kind = '', name = '', layer = 'lib', di = 'no'] = process.argv.slice(2);
if (!['area', 'feature'].includes(kind) || name === '') {
  refuse(
    'usage: apply-platform-scaffold.ts area <name> <layer> <yes|no>\n' +
      '       apply-platform-scaffold.ts feature <name>',
    2
  );
}

const shape = loadModuleShape(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
guard(() => assertName(shape, kind === 'area' ? 'Area name' : 'Feature name', name));
if (kind === 'area') {
  guard(() => guardPlatformAreaAnswers(layer, di));
}

const entries: PlatformEntries =
  kind === 'feature'
    ? platformFeatureEntries(name)
    : platformAreaEntries(layer, name, di === 'yes');
guard(() => guardFreshKeys(process.cwd(), entries));

const missing = Object.values(entries).filter(
  (target) => !existsSync(join(dirname(FILES.exports), target))
);
if (missing.length > 0) {
  refuse(
    `apply-platform-scaffold: generate the scaffold first; no file at ${missing.join(', ')}`,
    1
  );
}

const current: PlatformEntryFiles = {
  exports: readFileSync(FILES.exports, 'utf8'),
  tsconfig: readFileSync(FILES.tsconfig, 'utf8'),
  readme: readFileSync(FILES.readme, 'utf8'),
};
const applied = applyPlatformEntries(current, entries);

const formatManifest = async (
  file: keyof PlatformEntryFiles
): Promise<readonly [keyof PlatformEntryFiles, string]> => {
  const options = await resolveConfig(FILES[file]);
  return [file, await format(applied[file], { ...options, filepath: FILES[file] })];
};

const formatted = await Promise.all(
  (Object.keys(FILES) as (keyof PlatformEntryFiles)[]).map(formatManifest)
).catch((error: unknown) =>
  refuse(`apply-platform-scaffold: no manifest was written: ${(error as Error).message}`, 1)
);
formatted.forEach(([file, text]) => writeFileSync(FILES[file], text));
process.stdout.write(`applied ${Object.keys(entries).join(', ')}\n`);
