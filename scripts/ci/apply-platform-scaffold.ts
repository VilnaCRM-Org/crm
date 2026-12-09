import { readFileSync, writeFileSync } from 'node:fs';

import { format, resolveConfig } from 'prettier';

import {
  applyPlatformEntries,
  platformAreaEntries,
  platformFeatureEntries,
  type PlatformEntryFiles,
} from '../../plopfile';

const FILES: PlatformEntryFiles = {
  exports: 'src/platform/package.json',
  tsconfig: 'tsconfig.paths.json',
  readme: 'src/platform/README.md',
};

const [kind = '', name = '', layer = 'lib', di = 'no'] = process.argv.slice(2);
if (!['area', 'feature'].includes(kind) || name === '') {
  process.stderr.write('usage: apply-platform-scaffold.ts area <name> <layer> <yes|no>\n');
  process.stderr.write('       apply-platform-scaffold.ts feature <name>\n');
  process.exit(2);
}

const entries =
  kind === 'feature'
    ? platformFeatureEntries(name)
    : platformAreaEntries(layer, name, di === 'yes');
const current: PlatformEntryFiles = {
  exports: readFileSync(FILES.exports, 'utf8'),
  tsconfig: readFileSync(FILES.tsconfig, 'utf8'),
  readme: readFileSync(FILES.readme, 'utf8'),
};
const applied = applyPlatformEntries(current, entries);

await Promise.all(
  (Object.keys(FILES) as (keyof PlatformEntryFiles)[]).map(async (file) => {
    const options = await resolveConfig(FILES[file]);
    writeFileSync(FILES[file], await format(applied[file], { ...options, filepath: FILES[file] }));
  })
);
process.stdout.write(`applied ${Object.keys(entries).join(', ')}\n`);
