import appConfigValueGuard, {
  AppConfigValueGuard,
} from '@/platform/config/runtime-config/app-config-value-guard';
import cases from '@vilnacrm/platform-module/runtime-config/remote-path-cases';

describe('AppConfigValueGuard', () => {
  it('exports the guard as a module singleton', () => {
    expect(appConfigValueGuard).toBeInstanceOf(AppConfigValueGuard);
  });

  it('reads one table that names the user remote and holds both kinds of rows', () => {
    expect(cases.remote).toBe('user');
    expect(cases.valid.length).toBeGreaterThan(1);
    expect(cases.invalid.length).toBeGreaterThan(1);
  });

  it.each(cases.valid)('accepts the manifest path %s', (value) => {
    expect(appConfigValueGuard.isRemotePath(value, 'user')).toBe(true);
  });

  it.each(cases.invalid.map(({ reason, value }) => [reason, value]))(
    'rejects a path with %s (%s)',
    (_reason, value) => {
      expect(appConfigValueGuard.isRemotePath(value, 'user')).toBe(false);
    }
  );

  it.each(['http://api.example.com/v1', 'https://api.example.com'])('accepts the URL %s', (url) => {
    expect(appConfigValueGuard.isHttpUrl(url)).toBe(true);
  });

  it.each(['ftp://files.example', 'mailto:someone@example.com', 'not-a-url'])(
    'rejects %s as an HTTP URL',
    (value) => {
      expect(appConfigValueGuard.isHttpUrl(value)).toBe(false);
    }
  );
});
