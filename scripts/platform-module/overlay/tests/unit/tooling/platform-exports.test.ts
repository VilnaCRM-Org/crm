import fs from 'fs';
import path from 'path';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

type ExportMap = Record<string, string>;

interface ExportInputs {
  published: ExportMap;
  sources: ExportMap;
  exists: (file: string) => boolean;
  catalogs: (pattern: string) => string[];
}

const readMap = (file: string, field?: string): ExportMap => {
  const parsed = JSON.parse(fs.readFileSync(path.join(repoRoot, file), 'utf-8')) as Record<
    string,
    unknown
  >;
  return (field === undefined ? parsed : parsed[field]) as ExportMap;
};

const repoExists = (file: string): boolean => fs.existsSync(path.join(repoRoot, file));

const repoCatalogs = (pattern: string): string[] => {
  const folder = path.dirname(pattern.replace(/^\.\//, ''));
  return repoExists(folder)
    ? fs
        .readdirSync(path.join(repoRoot, folder))
        .filter((file) => file.endsWith('.json'))
        .sort()
    : [];
};

const exportFindings = ({ published, sources, exists, catalogs }: ExportInputs): string[] => [
  ...Object.keys(published)
    .filter((key) => !(key in sources))
    .map((key) => `${key}: published with no source target`),
  ...Object.keys(sources)
    .filter((key) => !(key in published))
    .map((key) => `${key}: a source target that package.json does not publish`),
  ...Object.entries(sources)
    .filter(([key, target]) => !key.includes('*') && !exists(target.replace(/^\.\//, '')))
    .map(([key, target]) => `${key}: ${target} does not exist`),
  ...Object.entries(sources)
    .filter(([key, target]) => key.includes('*') && catalogs(target).join() !== 'en.json,uk.json')
    .map(([key]) => `${key}: does not hold exactly the en and uk catalogs`),
];

const realInputs = (): ExportInputs => ({
  published: readMap('package.json', 'exports'),
  sources: readMap('config/source-exports.json'),
  exists: repoExists,
  catalogs: repoCatalogs,
});

describe('the published exports map and its source targets', () => {
  it('publishes every key from a source file or catalog that exists', () => {
    expect(exportFindings(realInputs())).toEqual([]);
  });

  it('holds a non-vacuous key set: code keys and the three catalog keys', () => {
    const keys = Object.keys(realInputs().sources);
    expect(keys.filter((key) => !key.includes('*')).length).toBeGreaterThanOrEqual(98);
    expect(keys.filter((key) => key.includes('*'))).toEqual([
      './ui/route-fallback/i18n/*.json',
      './ui/ui-footer/i18n/*.json',
      './ui/error-boundary/i18n/*.json',
    ]);
  });

  it('fails a missing target, an unpublished source and a published key with no source', () => {
    const inputs = realInputs();
    expect(
      exportFindings({
        ...inputs,
        published: { ...inputs.published, './ghost': './dist/ghost.js' },
        sources: { ...inputs.sources, './stray': './src/stray.ts' },
      })
    ).toEqual([
      './ghost: published with no source target',
      './stray: a source target that package.json does not publish',
      './stray: ./src/stray.ts does not exist',
    ]);
  });

  it('fails a catalog key whose folder lost a locale', () => {
    const inputs = realInputs();
    expect(
      exportFindings({
        ...inputs,
        catalogs: (pattern) =>
          pattern.includes('ui-footer') ? ['en.json'] : inputs.catalogs(pattern),
      })
    ).toEqual(['./ui/ui-footer/i18n/*.json: does not hold exactly the en and uk catalogs']);
  });
});
