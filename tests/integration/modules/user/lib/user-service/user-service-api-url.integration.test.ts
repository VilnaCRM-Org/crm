import { buildAppConfigReader, buildHttpUrl } from '@tests/builders';

import '../../../../setup';

describe('UserServiceApiUrl Integration', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...ORIGINAL_ENV };
  });

  afterAll(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  const resolveUrl = async (apiBaseUrl?: string): Promise<string> => {
    const { default: UserServiceApiUrl } =
      await import('@/modules/user/lib/user-service/user-service-api-url');
    return new UserServiceApiUrl(buildAppConfigReader({ apiBaseUrl })).resolve('/api/a');
  };

  it('falls back to the local mock when nothing is configured outside production', async () => {
    delete process.env.REACT_APP_MOCKOON_URL;
    process.env.NODE_ENV = 'test';

    await expect(resolveUrl()).resolves.toBe('http://localhost:8080/api/a');
  });

  it('appends the path to the build-time mock URL', async () => {
    process.env.REACT_APP_MOCKOON_URL = ' http://mock.example:8080/ ';
    process.env.NODE_ENV = 'test';

    await expect(resolveUrl()).resolves.toBe('http://mock.example:8080/api/a');
  });

  it('throws in production when no URL is configured', async () => {
    delete process.env.REACT_APP_MOCKOON_URL;
    process.env.NODE_ENV = 'production';

    await expect(resolveUrl()).rejects.toThrow(
      /A user-service API URL must be defined in production environment/
    );
  });

  it('prefers the runtime API base URL over the build-time one', async () => {
    const runtimeUrl = buildHttpUrl();
    process.env.REACT_APP_MOCKOON_URL = 'http://build-time.example.com';
    process.env.NODE_ENV = 'production';

    await expect(resolveUrl(runtimeUrl)).resolves.toBe(`${runtimeUrl}/api/a`);
  });
});
