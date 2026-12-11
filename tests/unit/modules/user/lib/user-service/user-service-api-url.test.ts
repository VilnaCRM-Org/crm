import { buildAppConfigReader, buildHttpUrl } from '@tests/builders';
import type { AppConfigReader } from '@vilnacrm/platform-module/runtime-config/types';

describe('UserServiceApiUrl', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  const resolveUrl = async (
    path: string,
    appConfig: AppConfigReader = buildAppConfigReader()
  ): Promise<string> => {
    const { default: UserServiceApiUrl } =
      await import('@/modules/user/lib/user-service/user-service-api-url');
    return new UserServiceApiUrl(appConfig).resolve(path);
  };

  it('appends the path to the build-time mock URL', async () => {
    process.env.REACT_APP_MOCKOON_URL = 'http://mock.example:8080';

    await expect(resolveUrl('/api/a')).resolves.toBe('http://mock.example:8080/api/a');
  });

  it('prefers the runtime API base URL and drops its trailing slashes', async () => {
    const runtimeUrl = buildHttpUrl('/');
    process.env.REACT_APP_MOCKOON_URL = 'http://mock.example:8080';
    const appConfig = buildAppConfigReader({ apiBaseUrl: `${runtimeUrl}//` });

    await expect(resolveUrl('/api/a', appConfig)).resolves.toBe(
      `${runtimeUrl.replace(/\/+$/, '')}/api/a`
    );
  });

  it('keeps a path prefix of the base URL', async () => {
    const appConfig = buildAppConfigReader({ apiBaseUrl: 'https://api.example/user-service/' });

    await expect(resolveUrl('/api/a', appConfig)).resolves.toBe(
      'https://api.example/user-service/api/a'
    );
  });

  it('falls back to the local mock outside production', async () => {
    delete process.env.REACT_APP_MOCKOON_URL;
    process.env.NODE_ENV = 'test';

    await expect(resolveUrl('/api/a')).resolves.toBe('http://localhost:8080/api/a');
  });

  it('throws in production when no URL is configured, naming both keys', async () => {
    delete process.env.REACT_APP_MOCKOON_URL;
    process.env.NODE_ENV = 'production';

    await expect(resolveUrl('/api/a')).rejects.toThrow(
      'A user-service API URL must be defined in production environment. Set apiBaseUrl in the ' +
        'runtime configuration (APP_CONFIG_API_BASE_URL) or REACT_APP_MOCKOON_URL at build time. ' +
        'Cannot default to localhost.'
    );
  });

  it('satisfies production from the runtime URL alone', async () => {
    delete process.env.REACT_APP_MOCKOON_URL;
    process.env.NODE_ENV = 'production';
    const appConfig = buildAppConfigReader({ apiBaseUrl: 'https://api.example' });

    await expect(resolveUrl('/api/a', appConfig)).resolves.toBe('https://api.example/api/a');
  });
});
