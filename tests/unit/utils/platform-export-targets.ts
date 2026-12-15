import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import type { PlatformExportMap } from '@scripts/platform-staging-aliases';

const relative = (path: string): string => path.replace(/^\.\//, '');

export const CATALOG_LOCALES = ['en', 'uk'];

const leafKeys = (value: unknown, prefix = ''): string[] =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.entries(value).flatMap(([key, child]) =>
        leafKeys(child, prefix ? `${prefix}.${key}` : key)
      )
    : [prefix];

const parseObject = (path: string): unknown => {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : null;
};

const catalogErrors = (folder: string, key: string, target: string): string[] => {
  const [head = ''] = relative(target).split('*');
  const catalogs = CATALOG_LOCALES.map((locale) =>
    parseObject(join(folder, 'src/platform', `${head}${locale}.json`))
  );
  if (catalogs.some((catalog) => catalog === null)) {
    return [`${key}: a catalog is not a JSON object`];
  }
  const [en = [], uk = []] = catalogs.map((catalog) => leafKeys(catalog).sort());
  return isDeepStrictEqual(en, uk) ? [] : [`${key}: en and uk key sets differ`];
};

export const exportTargetErrors = (folder: string, exportsMap: PlatformExportMap): string[] =>
  Object.entries(exportsMap).flatMap(([key, target]) => {
    const stars = key.split('*').length - 1;
    if (stars > 1) return [`${key}: holds ${stars} * where a pattern key may hold one`];
    if (stars === 1) return catalogErrors(folder, key, target);
    return existsSync(join(folder, 'src/platform', relative(target)))
      ? []
      : [`${key}: ${target} does not exist`];
  });
