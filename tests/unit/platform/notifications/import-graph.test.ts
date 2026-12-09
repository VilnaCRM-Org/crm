import { readdirSync, readFileSync } from 'fs';
import { join, relative, resolve } from 'path';

const PLATFORM_ROOT = resolve(__dirname, '../../../../src/platform');
const NOTIFICATIONS_ROOT = join(PLATFORM_ROOT, 'notifications');
const LEAF_ROOTS = [NOTIFICATIONS_ROOT, join(PLATFORM_ROOT, 'utils/live-region')];
const FORBIDDEN_ALIAS = /^(@\/|@auth(\/|$)|@vilnacrm\/crm-platform(?!\/live-region\/))/;
const SPECIFIER_PATTERNS = [
  /\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
  /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
];

const listSources = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? listSources(path) : [path];
  });

const readSpecifiers = (source: string): string[] =>
  SPECIFIER_PATTERNS.flatMap((pattern) =>
    Array.from(source.matchAll(pattern), (match) => match[1] ?? '')
  );

const escapes = (file: string, specifier: string): boolean => {
  if (FORBIDDEN_ALIAS.test(specifier)) return true;
  if (!specifier.startsWith('.')) return false;
  const target = resolve(file, '..', specifier);
  return LEAF_ROOTS.every((leaf) => relative(leaf, target).startsWith('..'));
};

describe('src/platform/notifications import graph', () => {
  it('has source files to check', () => {
    expect(listSources(NOTIFICATIONS_ROOT).length).toBeGreaterThanOrEqual(8);
  });

  it.each(
    listSources(NOTIFICATIONS_ROOT).map((file) => [relative(NOTIFICATIONS_ROOT, file), file])
  )(
    '%s reaches no module, component, hook, provider, service or other platform area',
    (_name, file) => {
      const offending = readSpecifiers(readFileSync(String(file), 'utf8')).filter((specifier) =>
        escapes(String(file), specifier)
      );

      expect(offending).toEqual([]);
    }
  );

  describe('the scanner itself', () => {
    const file = join(NOTIFICATIONS_ROOT, 'probe.ts');

    it.each([
      ["import { x } from '@/modules/user';"],
      ["import type { X } from '@/platform/ui/notification-outlet/types';"],
      ["import useY from '@/hooks/use-y';"],
      ["export { z } from '@vilnacrm/crm-platform/di';"],
      ["import '@vilnacrm/crm-platform/error-handling';"],
      ["const lazy = import('@/modules/user');"],
      ["import { x } from '@auth/stores';"],
      ["import { x } from '../hooks/use-x';"],
      ["import core from '../observability/observability-core';"],
      ["import env from '@/platform/config/env';"],
    ])('flags %s', (line) => {
      const flagged = readSpecifiers(line).filter((specifier) => escapes(file, specifier));

      expect(flagged).toHaveLength(1);
    });

    it.each([
      ["import { create } from 'zustand';"],
      ["import type { RefObject } from 'react';"],
      ["import ALTERNATING_MARK from '@vilnacrm/crm-platform/live-region/alternating-mark';"],
      ["import type { A } from './types/a';"],
      ["import ALTERNATING_MARK from '../utils/live-region/alternating-mark';"],
    ])('passes %s', (line) => {
      const flagged = readSpecifiers(line).filter((specifier) => escapes(file, specifier));

      expect(flagged).toEqual([]);
    });
  });
});
