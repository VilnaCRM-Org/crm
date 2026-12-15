import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';
import cases from '@vilnacrm/platform-module/runtime-config/remote-path-cases';

import { buildAppConfigValues, buildHttpUrl } from '../../utils/builders';

type AppConfigModule = typeof import('@/platform/config/runtime-config/app-config');

function loadAppConfig(): Promise<AppConfigModule> {
  jest.resetModules();

  return import('@/platform/config/runtime-config/app-config');
}

describe('appConfig', () => {
  beforeEach(() => {
    clearConfigBlock();
  });

  afterAll(() => {
    clearConfigBlock();
  });

  it('exposes and freezes a valid runtime configuration', async () => {
    const values = buildAppConfigValues({
      apiBaseUrl: buildHttpUrl('/api'),
      graphqlUrl: buildHttpUrl('/graphql'),
      flags: {},
    });
    writeConfigBlock(JSON.stringify(values));

    const { default: appConfig, AppConfig } = await loadAppConfig();

    expect(appConfig).toBeInstanceOf(AppConfig);
    expect(appConfig.get()).toEqual(values);
    expect(appConfig.apiBaseUrl()).toBe(values.apiBaseUrl);
    expect(appConfig.graphqlUrl()).toBe(values.graphqlUrl);
    expect(Object.isFrozen(appConfig.get())).toBe(true);
  });

  it('reads an empty configuration when the block is absent', async () => {
    const { default: appConfig } = await loadAppConfig();

    expect(appConfig.get()).toStrictEqual({});
    expect(appConfig.apiBaseUrl()).toBeUndefined();
    expect(appConfig.graphqlUrl()).toBeUndefined();
    expect(Object.isFrozen(appConfig.get())).toBe(true);
  });

  it('freezes the nested flags object, not just the top level', async () => {
    writeConfigBlock(JSON.stringify({ flags: {} }));

    const { default: appConfig } = await loadAppConfig();
    const flags = appConfig.get().flags;

    expect(flags).toEqual({});
    expect(Object.isFrozen(flags)).toBe(true);
    expect(Reflect.set(flags as object, 'probeFlag', true)).toBe(false);
    expect(appConfig.get().flags).toEqual({});
  });

  it.each(cases.valid)('accepts and freezes the user manifest path %s', async (user) => {
    writeConfigBlock(JSON.stringify({ remotes: { user } }));

    const { default: appConfig } = await loadAppConfig();
    const remotes = appConfig.get().remotes;

    expect(remotes).toEqual({ user });
    expect(Object.isFrozen(remotes)).toBe(true);
    expect(Reflect.set(remotes as object, 'user', '/elsewhere')).toBe(false);
  });

  it.each(cases.invalid.map(({ reason, value }) => [reason, value]))(
    'fails fast on a user manifest path with %s (%s)',
    async (_reason, user) => {
      writeConfigBlock(JSON.stringify({ remotes: { user } }));

      const error = await loadAppConfig().then(
        () => null,
        (thrown: unknown) => thrown as Error
      );

      expect(error?.message).toMatch(/^Invalid runtime configuration/);
      expect(error?.message).toContain('Expected /remotes/user/<version>/mf-manifest.json');
      expect(error?.message).toContain('remotes.user');
    }
  );

  it('fails fast and names a remote the build does not know', async () => {
    writeConfigBlock(
      JSON.stringify({ remotes: { user: cases.valid[0], notifications: cases.valid[0] } })
    );

    await expect(loadAppConfig()).rejects.toThrow(
      /Invalid runtime configuration[\s\S]*notifications/
    );
  });

  it('reads a block with no remotes as valid, with no remotes key', async () => {
    writeConfigBlock(JSON.stringify({ flags: {} }));

    const { default: appConfig } = await loadAppConfig();

    expect(appConfig.get()).toEqual({ flags: {} });
    expect('remotes' in appConfig.get()).toBe(false);
  });

  it('fails fast and names the field when a URL is malformed', async () => {
    writeConfigBlock(JSON.stringify({ apiBaseUrl: 'not-a-url' }));

    await expect(loadAppConfig()).rejects.toThrow(/Invalid runtime configuration[\s\S]*apiBaseUrl/);
  });

  it.each(['mailto:someone@example.com', 'ftp://files.example/api', 'javascript:alert(1)'])(
    'rejects the non-http(s) URL %s, matching what the container entrypoint enforces',
    async (apiBaseUrl) => {
      writeConfigBlock(JSON.stringify({ apiBaseUrl }));

      await expect(loadAppConfig()).rejects.toThrow(
        /Invalid runtime configuration[\s\S]*apiBaseUrl/
      );
    }
  );

  it.each(['xhttp://api.example.com', 'httpx://api.example.com', 'shttps://api.example.com'])(
    'rejects %s, whose scheme merely embeds http rather than being it',
    async (apiBaseUrl) => {
      writeConfigBlock(JSON.stringify({ apiBaseUrl }));

      await expect(loadAppConfig()).rejects.toThrow(
        /Invalid runtime configuration[\s\S]*apiBaseUrl/
      );
    }
  );

  it.each(['http://api.example.com', 'https://api.example.com'])(
    'accepts the plain %s scheme',
    async (apiBaseUrl) => {
      writeConfigBlock(JSON.stringify({ apiBaseUrl }));

      const { default: appConfig } = await loadAppConfig();

      expect(appConfig.apiBaseUrl()).toBe(apiBaseUrl);
    }
  );

  it('fails fast and names the key when the configuration carries an unknown setting', async () => {
    writeConfigBlock(JSON.stringify({ mainLanguage: 'uk' }));

    await expect(loadAppConfig()).rejects.toThrow(
      /Invalid runtime configuration[\s\S]*mainLanguage/
    );
  });

  it('fails fast and names a flag the configuration declares but the build does not', async () => {
    writeConfigBlock(JSON.stringify({ flags: { retiredFlag: false } }));

    await expect(loadAppConfig()).rejects.toThrow(
      /Invalid runtime configuration[\s\S]*retiredFlag/
    );
  });

  it('aggregates every offending field into a single error', async () => {
    writeConfigBlock(
      JSON.stringify({ apiBaseUrl: 'not-a-url', graphqlUrl: 'also-not-a-url', unknownKey: 1 })
    );

    const error = await loadAppConfig().then(
      () => null,
      (thrown: unknown) => thrown as Error
    );

    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toMatch(/apiBaseUrl/);
    expect(error?.message).toMatch(/graphqlUrl/);
    expect(error?.message).toMatch(/unknownKey/);
  });
});
