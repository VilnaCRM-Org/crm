import type { RemoteName } from '../../types/runtime-config/app-config';

const MANIFEST_SUFFIX = '/mf-manifest.json';
const VERSION_NUMBER = /^\d+$/;
const PRERELEASE_IDENTIFIER = /^[0-9A-Za-z]+$/;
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
    const prefix = `/remotes/${remote}/`;

    return (
      value.startsWith(prefix) &&
      value.endsWith(MANIFEST_SUFFIX) &&
      this.isVersion(value.slice(prefix.length, value.length - MANIFEST_SUFFIX.length))
    );
  }

  private isVersion(version: string): boolean {
    return version
      .split('-')
      .every((part, index) => (index === 0 ? this.isCore(part) : this.isPrerelease(part)));
  }

  private isCore(part: string): boolean {
    const numbers = part.split('.');

    return (
      numbers.length === VERSION_NUMBERS && numbers.every((number) => VERSION_NUMBER.test(number))
    );
  }

  private isPrerelease(part: string): boolean {
    return part.split('.').every((identifier) => PRERELEASE_IDENTIFIER.test(identifier));
  }
}

const appConfigValueGuard = new AppConfigValueGuard();

export default appConfigValueGuard;
