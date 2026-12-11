import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLATFORM_SPECIFIER = '@vilnacrm/platform-module';
export const PLATFORM_STAGING_FOLDER = 'src/platform';

export type PlatformExportMap = Readonly<Record<string, string>>;
export type PlatformAliasMap = Record<string, string>;

const ESCAPED_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

export class PlatformStagingAliasReader {
  private readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public exportsMap(): PlatformExportMap {
    const manifestPath = join(this.root, PLATFORM_STAGING_FOLDER, 'package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      readonly exports?: PlatformExportMap;
    };
    return manifest.exports ?? {};
  }

  public tsconfigPaths(exportsMap: PlatformExportMap): Record<string, string[]> {
    return Object.fromEntries(
      Object.entries(exportsMap).map(([key, target]) => [
        this.specifierOf(key),
        [`./${PLATFORM_STAGING_FOLDER}/${this.relative(target)}`],
      ])
    );
  }

  public bundlerAliases(exportsMap: PlatformExportMap): PlatformAliasMap {
    return Object.fromEntries(
      Object.entries(exportsMap).flatMap(([key, target]) =>
        this.expand(key, target).map(([expandedKey, expandedTarget]) => [
          `${this.specifierOf(expandedKey)}$`,
          join(this.root, PLATFORM_STAGING_FOLDER, this.relative(expandedTarget)),
        ])
      )
    );
  }

  public jestModuleNameMapper(exportsMap: PlatformExportMap): PlatformAliasMap {
    return Object.fromEntries(
      Object.entries(exportsMap).map(([key, target]) => [
        `^${this.escape(this.specifierOf(key)).replace('\\*', '(.*)')}$`,
        `<rootDir>/${PLATFORM_STAGING_FOLDER}/${this.relative(target).replaceAll('*', '$1')}`,
      ])
    );
  }

  private specifierOf(key: string): string {
    return `${PLATFORM_SPECIFIER}/${this.relative(key)}`;
  }

  private relative(path: string): string {
    return path.replace(/^\.\//, '');
  }

  private escape(value: string): string {
    return value.replace(ESCAPED_CHARACTERS, '\\$&');
  }

  private expand(key: string, target: string): [string, string][] {
    if (!key.includes('*')) {
      return [[key, target]];
    }
    const [targetPrefix = '', targetSuffix = ''] = this.relative(target).split('*');
    const [keyPrefix = '', keySuffix = ''] = key.split('*');
    const folder = join(this.root, PLATFORM_STAGING_FOLDER, targetPrefix);
    return readdirSync(folder)
      .filter((file) => file.endsWith(targetSuffix))
      .sort()
      .map((file) => {
        const stem = file.slice(0, file.length - targetSuffix.length);
        return [`${keyPrefix}${stem}${keySuffix}`, `./${targetPrefix}${file}`];
      });
  }
}
