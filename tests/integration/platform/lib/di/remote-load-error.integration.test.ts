import '../../../setup';
import { ContainerProvider } from '@/platform/lib/di/container-provider';
import recoveryStrategyDetector from '@/platform/lib/reliability/recovery-strategy-detector';
import type { ModuleRegistrarSet } from '@vilnacrm/platform-module/di/types';
import RemoteLoadError from '@vilnacrm/platform-module/reliability/remote-load-error';

describe('a failed remote registrar source (integration with the recovery model)', () => {
  it('rejects the user load with a reload-classified RemoteLoadError', async () => {
    const provider = new ContainerProvider();
    const failure = new TypeError('Failed to fetch dynamically imported module: /remotes/user');
    const load = jest
      .fn<Promise<ModuleRegistrarSet>, []>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ items: [] });
    provider.use('shell', { load: async () => ({ items: [] }) });
    provider.use('user', { load });

    await expect(provider.load('shell')).resolves.toBeDefined();
    const error = await provider.load('user').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(RemoteLoadError);
    expect(error).toMatchObject({ remote: 'user', cause: failure });
    expect(recoveryStrategyDetector.classify(error)).toMatchObject({
      recoverable: true,
      strategy: 'reload',
      messageKey: 'error_boundary.chunk_load',
      severity: 'error',
    });
    await expect(provider.load('user')).resolves.toBeDefined();
  });

  it('reports no container before a load and rejects a source name never registered', async () => {
    const provider = new ContainerProvider();

    expect(() => provider.current()).toThrow('container not loaded');
    await expect(provider.load('user')).rejects.toThrow('no registrar source named user');
  });
});
