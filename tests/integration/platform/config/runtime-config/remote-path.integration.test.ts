import '../../../setup';
import { clearConfigBlock, writeConfigBlock } from '@tests/utils/config-block';
import cases from '@vilnacrm/platform-module/runtime-config/remote-path-cases';

type AppConfigModule = typeof import('@/platform/config/runtime-config/app-config');
type SourceModule = typeof import('@vilnacrm/platform-module/runtime-config');

interface ConfigLayers {
  readonly appConfig: Promise<AppConfigModule>;
  readonly source: SourceModule['default'];
}

const loadLayers = async (block: unknown): Promise<ConfigLayers> => {
  writeConfigBlock(JSON.stringify(block));
  jest.resetModules();
  const { default: source } = await import('@vilnacrm/platform-module/runtime-config');
  const appConfig = import('@/platform/config/runtime-config/app-config');
  appConfig.catch(() => undefined);
  return { appConfig, source };
};

describe('the user remote path through the boot read and the zod layer', () => {
  afterEach(() => {
    clearConfigBlock();
  });

  it.each(cases.valid)('accepts %s in both layers and returns it unchanged', async (user) => {
    const { appConfig, source } = await loadLayers({ remotes: { user } });
    const { default: config } = await appConfig;

    expect(source.remotePath('user')).toBe(user);
    expect(config.get().remotes).toEqual({ user });
    expect(Object.isFrozen(config.get().remotes)).toBe(true);
  });

  it.each(cases.invalid.map(({ reason, value }) => [reason, value]))(
    'rejects a path with %s in both layers (%s)',
    async (_reason, user) => {
      const { appConfig, source } = await loadLayers({ remotes: { user } });

      expect(source.remotePath('user')).toBeUndefined();
      await expect(appConfig).rejects.toThrow('Expected /remotes/user/<version>/mf-manifest.json');
    }
  );

  it('reads a block with no remotes as valid in both layers', async () => {
    const apiBaseUrl = 'https://api.example.com';
    const { appConfig, source } = await loadLayers({ apiBaseUrl });
    const { default: config } = await appConfig;

    expect(source.remotePath('user')).toBeUndefined();
    expect(source.url('apiBaseUrl')).toBe(apiBaseUrl);
    expect(config.get()).toEqual({ apiBaseUrl });
  });

  it('reports remotes that are not an object as absent at boot', async () => {
    const { source } = await loadLayers({ remotes: [cases.valid[0]] });

    expect(source.remotePath('user')).toBeUndefined();
  });
});
