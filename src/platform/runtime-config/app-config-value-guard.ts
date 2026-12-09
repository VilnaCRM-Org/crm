import type { RemoteName } from './types/app-config';

const REMOTES_SEGMENT = 'remotes';
const MANIFEST_FILE = 'mf-manifest.json';
const VERSION_NUMBER = /^\d+$/;
const PRERELEASE_IDENTIFIER = /^[0-9A-Za-z-]+$/;
const VERSION_NUMBERS = 3;

export class AppConfigValueGuard {
  public isHttpUrl(value: string): boolean {
    try {
      const { protocol } = new URL(value);

      return protocol === 'http:' || protocol === 'https:';
    } catch {
      return false;
    }
  }

  public isRemotePath(value: string, remote: RemoteName): boolean {
    const [root, prefix, name, version = '', file, ...rest] = value.split('/');

    return (
      root === '' &&
      prefix === REMOTES_SEGMENT &&
      name === remote &&
      this.isVersion(version) &&
      file === MANIFEST_FILE &&
      rest.length === 0
    );
  }

  private isVersion(version: string): boolean {
    const dash = version.indexOf('-');
    const numbers = (dash < 0 ? version : version.slice(0, dash)).split('.');
    const prerelease = dash < 0 ? [] : version.slice(dash + 1).split('.');

    return (
      numbers.length === VERSION_NUMBERS &&
      numbers.every((part) => VERSION_NUMBER.test(part)) &&
      prerelease.every((part) => PRERELEASE_IDENTIFIER.test(part))
    );
  }
}

const appConfigValueGuard = new AppConfigValueGuard();

export default appConfigValueGuard;
