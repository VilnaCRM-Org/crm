// @jest-environment @stryker-mutator/jest-runner/jest-env/node

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import moduleShape from '../../../config/module-shape.json';
import {
  PLATFORM_AREA_FILES,
  PLATFORM_FEATURE_FILES,
  PLATFORM_LAYERS,
  PLATFORM_REGISTRAR_FILES,
  addReadmeRow,
  applyPlatformEntries,
  fillTokens,
  platformAreaEntries,
  platformFeatureEntries,
  platformInstructions,
  readmeGroup,
} from '../../../plopfile';

const root = resolve(__dirname, '..', '..', '..');
const readText = (file: string): string => readFileSync(join(root, file), 'utf8');

describe('the platform generators (#419, Story 2.23)', () => {
  it.each([...PLATFORM_AREA_FILES, ...PLATFORM_REGISTRAR_FILES, ...PLATFORM_FEATURE_FILES])(
    'ships the template $template',
    ({ template }) => {
      expect(existsSync(join(root, 'scripts', 'templates', template))).toBe(true);
    }
  );

  it('offers exactly the lib, utils and config layers', () => {
    expect(PLATFORM_LAYERS).toEqual(['lib', 'utils', 'config']);
  });

  it('emits a feature only into feature-allowed folders', () => {
    const layers = PLATFORM_FEATURE_FILES.filter(({ path }) => path.startsWith('src/'))
      .map(({ path }) => fillTokens(path, { feature: 'presence' }).split('/')[4])
      .sort();

    expect(layers).toEqual(['hooks', 'stores', 'types']);
    layers.forEach((layer) => expect(moduleShape.feature.allowedFolders).toContain(layer));
  });

  it('fills every placeholder of a path', () => {
    expect(
      fillTokens('src/platform/{{layer}}/{{area}}/{{area}}.ts', { layer: 'lib', area: 'x' })
    ).toBe('src/platform/lib/x/x.ts');
  });

  it('names an area key, its types key and, with a registrar, its di and tokens keys', () => {
    expect(platformAreaEntries('utils', 'flags', false)).toEqual({
      './flags': './utils/flags/index.ts',
      './flags/types': './types/flags/index.ts',
    });
    expect(platformAreaEntries('lib', 'flags', true)).toEqual({
      './flags': './lib/flags/index.ts',
      './flags/types': './types/flags/index.ts',
      './flags/di': './lib/flags/di.ts',
      './flags/tokens': './lib/flags/tokens.ts',
    });
  });

  it('names a feature key for its hook, its store and its types', () => {
    expect(platformFeatureEntries('presence')).toEqual({
      './presence': './features/presence/hooks/use-presence.ts',
      './presence/store': './features/presence/stores/use-presence-store.ts',
      './presence/types': './features/presence/types/index.ts',
    });
  });

  it.each([
    ['./hooks/use-x.ts', { folder: 'hooks/', relative: 'use-x.ts' }],
    ['./lib/flags/index.ts', { folder: 'lib/flags/', relative: 'index.ts' }],
    ['./features/p/hooks/use-p.ts', { folder: 'features/p/', relative: 'hooks/use-p.ts' }],
  ])('groups the README row of %s under its folder', (target, group) => {
    expect(readmeGroup(target)).toEqual(group);
  });

  it('adds a row under an existing heading and a new heading when there is none', () => {
    const readme =
      '# T\n\n### `hooks/`\n\n| Key | Target |\n| --- | ------ |\n| `./a` | `a.ts` |\n';

    expect(addReadmeRow(readme, './b', './hooks/b.ts')).toBe(
      '# T\n\n### `hooks/`\n\n| Key | Target |\n| --- | ------ |\n| `./b` | `b.ts` |\n' +
        '| `./a` | `a.ts` |\n'
    );
    expect(addReadmeRow(readme, './c', './lib/c/index.ts')).toBe(
      `${readme}\n### \`lib/c/\`\n\n| Key | Target |\n| --- | ------ |\n` +
        '| `./c` | `index.ts` |\n'
    );
  });

  it('applies the entries to the exports map, the tsconfig paths and the README table', () => {
    const entries = platformAreaEntries('lib', 'flags', false);
    const applied = applyPlatformEntries(
      {
        exports: readText('src/platform/package.json'),
        tsconfig: readText('tsconfig.paths.json'),
        readme: readText('src/platform/README.md'),
      },
      entries
    );
    const manifest = JSON.parse(applied.exports) as { exports: Record<string, string> };
    const tsconfig = JSON.parse(applied.tsconfig) as {
      compilerOptions: { paths: Record<string, string[]> };
    };

    expect(manifest.exports['./flags']).toBe('./lib/flags/index.ts');
    expect(tsconfig.compilerOptions.paths['@vilnacrm/platform-module/flags/types']).toEqual([
      './src/platform/types/flags/index.ts',
    ]);
    expect(applied.readme).toContain('### `lib/flags/`');
    expect(applied.readme).toContain('| `./flags/types` | `index.ts` |');
  });

  it('prints the shell aggregator lines only for an area with a registrar', () => {
    const entries = platformAreaEntries('lib', 'flags', true);
    const withRegistrar = platformInstructions(entries, {
      name: 'flagsRegistrar',
      specifier: '@vilnacrm/platform-module/flags/di',
    });

    expect(withRegistrar).toContain('    "./flags/di": "./lib/flags/di.ts",');
    expect(withRegistrar).toContain(
      '    "@vilnacrm/platform-module/flags": ["./src/platform/lib/flags/index.ts"],'
    );
    expect(withRegistrar).toContain('    under ### `lib/flags/`: | `./flags` | `index.ts` |');
    expect(withRegistrar).toContain(
      "    import flagsRegistrar from '@vilnacrm/platform-module/flags/di';"
    );
    expect(platformInstructions(entries, null)).not.toContain('dependency-injection-config');
  });
});
