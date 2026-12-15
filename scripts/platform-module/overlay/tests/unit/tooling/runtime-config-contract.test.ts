import fs from 'fs';
import path from 'path';

import AppConfigSchema from '@/platform/config/runtime-config/app-config-schema';
import appConfigValueGuard from '@/platform/config/runtime-config/app-config-value-guard';
import featureFlagService from '@vilnacrm/platform-module/runtime-config/feature-flag-service';

import PlatformBoundGroupSuite from './platform-bound-group-suite';

const repoRoot = path.resolve(__dirname, '..', '..', '..');

const SCHEMA = 'src/config/runtime-config/app-config-schema.ts';
const UNION = 'src/types/runtime-config/feature-flag.ts';
const FLAG_SERVICE = 'src/config/runtime-config/feature-flag-service.ts';
const VALUE_GUARD = 'src/config/runtime-config/app-config-value-guard.ts';
const NON_URL_SETTINGS = ['flags', 'remotes'];
const READ_FILES = [SCHEMA, UNION, FLAG_SERVICE, VALUE_GUARD];

const readFile = (relativePath: string): string =>
  fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');

const missingOrEmpty = (relativePaths: readonly string[]): string[] =>
  relativePaths.filter((relativePath) => {
    const absolute = path.join(repoRoot, relativePath);
    return !fs.existsSync(absolute) || fs.readFileSync(absolute, 'utf8').trim() === '';
  });

const schemaFlagNames = (): string[] =>
  Object.keys(AppConfigSchema.shape.flags.unwrap().shape).sort();

const unionFlagNames = (source: string): string[] => {
  const members = /export type FeatureFlag\s*=\s*([^;]+);/.exec(source)?.[1];

  if (members === undefined) {
    throw new Error(
      `${UNION} no longer declares "export type FeatureFlag = ...". That union is what makes an ` +
        'unknown flag name a compile error, so it cannot be removed or renamed.'
    );
  }

  return Array.from(members.matchAll(/'([^']+)'/g), ([, name]) => name)
    .filter((name): name is string => name !== undefined)
    .sort();
};

const registeredFlagNames = (): string[] =>
  featureFlagService
    .names()
    .items.map(({ name }) => name)
    .sort();

const urlSettings = (): string[] =>
  Object.keys(AppConfigSchema.shape)
    .filter((key) => !NON_URL_SETTINGS.includes(key))
    .sort();

new PlatformBoundGroupSuite('runtime-config-contract').describe();

describe('runtime configuration contract', () => {
  it('reads only files that exist and are non-empty', () => {
    expect(missingOrEmpty(READ_FILES)).toEqual([]);
  });

  it('names a file it reads that is missing', () => {
    const moved = 'src/config/runtime/app-config-schema.ts';

    expect(missingOrEmpty([...READ_FILES, moved])).toEqual([moved]);
  });

  it('declares the same flags in the zod schema and the flag service', () => {
    expect(AppConfigSchema.shape.flags.unwrap().shape).toBeInstanceOf(Object);
    expect({ [SCHEMA]: schemaFlagNames() }).toEqual({ [SCHEMA]: registeredFlagNames() });
  });

  it('keeps the FeatureFlag union in step with FEATURE_FLAG_DEFAULTS', () => {
    expect({ [UNION]: unionFlagNames(readFile(UNION)) }).toEqual({
      [UNION]: registeredFlagNames(),
    });
  });

  it('reads the flag names of a union and fails when the union is gone', () => {
    expect(unionFlagNames("export type FeatureFlag = 'beta' | 'alpha';")).toEqual([
      'alpha',
      'beta',
    ]);
    expect(unionFlagNames('export type FeatureFlag = never;')).toEqual([]);
    expect(() => unionFlagNames('export type Flag = never;')).toThrow(
      'no longer declares "export type FeatureFlag = ...".'
    );
  });

  it('names every URL setting beside the flags and remotes', () => {
    expect(urlSettings()).toEqual(['apiBaseUrl', 'graphqlUrl', 'notificationEventsUrl']);
  });

  describe.each(urlSettings())('%s alone', (setting) => {
    it.each([
      ['http://localhost:4000/graphql', true],
      ['http://prod:3001', true],
      ['http://mockoon:8080/api', true],
      ['http://127.0.0.1:8080', true],
      ['https://api.example.com/graphql', true],
      ['mailto:someone@example.com', false],
      ['ftp://files.example/api', false],
      ['javascript:alert(1)', false],
      ['not-a-url', false],
      ['/api', false],
    ])('accepts %s in the schema and the paint-path guard alike (%s)', (url, accepted) => {
      const schemaAccepts = AppConfigSchema.safeParse({ [setting]: url }).success;
      const guardAccepts = appConfigValueGuard.isHttpUrl(url);

      expect({ schemaAccepts, guardAccepts }).toEqual({
        schemaAccepts: accepted,
        guardAccepts: accepted,
      });
    });
  });
});
