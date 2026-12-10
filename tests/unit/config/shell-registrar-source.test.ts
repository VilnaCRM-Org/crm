import loadIsolated from '@tests/unit/utils/isolated-module';
import type { ModuleRegistrarSet } from '@vilnacrm/platform-module/di/types';

const AGGREGATOR = '@/config/dependency-injection-config';

const loadRegistrars = (): Promise<ModuleRegistrarSet> =>
  loadIsolated(async () => (await import('@/config/shell-registrar-source')).default.load());

describe('ShellRegistrarSource', () => {
  afterEach(() => jest.dontMock(AGGREGATOR));

  it('resolves the registrars the aggregator module exports', async () => {
    const registrars: ModuleRegistrarSet = { items: [{ register: jest.fn() }] };
    jest.doMock(AGGREGATOR, () => ({ __esModule: true, default: registrars }));

    await expect(loadRegistrars()).resolves.toBe(registrars);
  });

  it('rejects when the aggregator import rejects', async () => {
    const failure = new Error('aggregator failed to evaluate');
    jest.doMock(AGGREGATOR, () => {
      throw failure;
    });

    await expect(loadRegistrars()).rejects.toBe(failure);
  });

  it('retries a chunk-load failure of the aggregator once', async () => {
    const registrars: ModuleRegistrarSet = { items: [] };
    const chunkFailure = Object.assign(new Error('Loading chunk 42 failed.'), {
      name: 'ChunkLoadError',
    });
    let attempts = 0;
    jest.doMock(AGGREGATOR, () => {
      attempts += 1;
      if (attempts === 1) throw chunkFailure;
      return { __esModule: true, default: registrars };
    });

    await expect(loadRegistrars()).resolves.toBe(registrars);
    expect(attempts).toBe(2);
  });
});
