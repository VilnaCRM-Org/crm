import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { PlatformExportMap } from '@scripts/platform-staging-aliases';

const root = resolve(__dirname, '..', '..', '..');

const moduleShape = JSON.parse(readFileSync(join(root, 'config/module-shape.json'), 'utf8')) as {
  readonly module: { readonly allowedFolders: readonly string[] };
  readonly feature: { readonly allowedFolders: readonly string[] };
};
const AREA_LAYERS = ['config', 'lib', 'utils', 'features'];
const LAYER_AREAS = ['config', 'hooks'];
const KEPT_AREA_NAMES = ['ui', 'locale', 'routes', 'notifications'];
const KEY_SEGMENT = /^[a-z0-9-]+$/;

const childFolders = (path: string): string[] =>
  existsSync(join(root, path))
    ? readdirSync(join(root, path), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];

export const platformAreas = (): ReadonlySet<string> =>
  new Set([
    ...AREA_LAYERS.flatMap((layer) => childFolders(`src/platform/${layer}`)),
    ...LAYER_AREAS,
    ...KEPT_AREA_NAMES,
  ]);

const memberError = (key: string, area: string, member: readonly string[]): string | null => {
  const typesAt = member.indexOf('types');
  const lastAt = member.length - 1;
  if (typesAt !== -1 && (typesAt !== lastAt || typesAt > (area === 'ui' ? 1 : 0))) {
    return `${key}: a type key is ./<area>/types`;
  }
  const bad = member.find(
    (segment, at) => !KEY_SEGMENT.test(segment) && !(at === lastAt && segment === '*.json')
  );
  return bad === undefined ? null : `${key}: ${bad} is not a member segment`;
};

export const keyFormErrors = (keys: readonly string[], areas: ReadonlySet<string>): string[] =>
  keys.flatMap((key) => {
    const [prefix, area = '', ...member] = key.split('/');
    const error =
      prefix === '.' && areas.has(area)
        ? memberError(key, area, member)
        : `${key}: ${area} is not a platform area`;
    return error === null ? [] : [error];
  });

export const targetShapeErrors = (targets: readonly string[]): string[] =>
  targets.flatMap((target) => {
    const [prefix, first = '', , layer = ''] = target.split('/');
    if (prefix !== '.' || !moduleShape.module.allowedFolders.includes(first)) {
      return [`${target}: ${first} is not a module-allowed folder`];
    }
    return first === 'features' && !moduleShape.feature.allowedFolders.includes(layer)
      ? [`${target}: ${layer} is not a feature-allowed folder`]
      : [];
  });

const TABLE_HEADING = /^### `([^`]+)`$/;
const TABLE_ROW = /^\| `(\.\/[^`]+)`\s*\| `([^`]+)`\s*\|$/;

export const readmeTable = (text: string): Record<string, string> => {
  let folder = '';
  const rows: [string, string][] = [];
  text.split('\n').forEach((line) => {
    folder = TABLE_HEADING.exec(line)?.[1] ?? folder;
    const row = TABLE_ROW.exec(line);
    if (row?.[1] !== undefined && row[2] !== undefined) rows.push([row[1], `./${folder}${row[2]}`]);
  });
  return Object.fromEntries(rows);
};

export const readmeTableErrors = (text: string, exportsMap: PlatformExportMap): string[] => {
  const table = readmeTable(text);
  const keys = [...new Set([...Object.keys(exportsMap), ...Object.keys(table)])].sort();
  return keys.flatMap((key) => {
    if (table[key] === exportsMap[key]) return [];
    if (table[key] === undefined) return [`${key} has no README row`];
    return exportsMap[key] === undefined
      ? [`${key} is in the README but not an exports key`]
      : [`${key}: the README names ${table[key]}, the exports map ${exportsMap[key]}`];
  });
};
