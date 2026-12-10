import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PLATFORM_SPECIFIER = '@vilnacrm/platform-module';
export const SOURCE_EXPORTS_FILE = 'config/source-exports.json';

export type SourceExportMap = Readonly<Record<string, string>>;
export type SourceAliasMap = Record<string, string>;

const ESCAPED_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

export class SourceExportAliasReader {
  private readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public sourceExports(): SourceExportMap {
    return JSON.parse(
      readFileSync(join(this.root, SOURCE_EXPORTS_FILE), 'utf8')
    ) as SourceExportMap;
  }

  public tsconfigPaths(sourceExports: SourceExportMap): Record<string, string[]> {
    return Object.fromEntries(
      Object.entries(sourceExports).map(([key, target]) => [this.specifierOf(key), [target]])
    );
  }

  public bundlerAliases(sourceExports: SourceExportMap): SourceAliasMap {
    return Object.fromEntries(
      Object.entries(sourceExports).flatMap(([key, target]) =>
        this.expand(key, target).map(([expandedKey, expandedTarget]) => [
          `${this.specifierOf(expandedKey)}$`,
          join(this.root, this.relative(expandedTarget)),
        ])
      )
    );
  }

  public jestModuleNameMapper(sourceExports: SourceExportMap): SourceAliasMap {
    return Object.fromEntries(
      Object.entries(sourceExports).map(([key, target]) => [
        `^${this.escape(this.specifierOf(key)).replace('\\*', '(.*)')}$`,
        `<rootDir>/${this.relative(target).replaceAll('*', '$1')}`,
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
    return readdirSync(join(this.root, targetPrefix))
      .filter((file) => file.endsWith(targetSuffix))
      .sort()
      .map((file) => {
        const stem = file.slice(0, file.length - targetSuffix.length);
        return [`${keyPrefix}${stem}${keySuffix}`, `./${targetPrefix}${file}`];
      });
  }
}
