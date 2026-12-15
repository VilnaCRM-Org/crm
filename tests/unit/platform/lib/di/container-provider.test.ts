import 'reflect-metadata';

import type { DependencyContainer } from 'tsyringe';

import { ContainerProvider } from '@/platform/lib/di/container-provider';
import recoveryStrategyDetector from '@/platform/lib/reliability/recovery-strategy-detector';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type {
  ModuleRegistrar,
  ModuleRegistrarSet,
  RegistrarSource,
} from '@vilnacrm/platform-module/di/types';
import RemoteLoadError from '@vilnacrm/platform-module/reliability/remote-load-error';

interface CountingSource extends RegistrarSource {
  readonly calls: () => number;
}

const registrarFor = (token: symbol, value: string): ModuleRegistrar => ({
  register: (container: DependencyContainer): void => {
    container.register(token, { useValue: value });
  },
});

const countingSource = (set: ModuleRegistrarSet): CountingSource => {
  let calls = 0;
  return {
    calls: () => calls,
    load: async (): Promise<ModuleRegistrarSet> => {
      calls += 1;
      return set;
    },
  };
};

const rejectingSource = (error: Error): RegistrarSource => ({
  load: () => Promise.reject(error),
});

describe('ContainerProvider', () => {
  it('throws container not loaded before any load', () => {
    expect(() => new ContainerProvider().current()).toThrow('container not loaded');
  });

  it('applies the source registrars and exposes the loaded container', async () => {
    const provider = new ContainerProvider();
    const token = Symbol('Greeting');
    provider.use('shell', countingSource({ items: [registrarFor(token, 'hello')] }));

    const loaded = await provider.load('shell');

    expect(loaded.resolve(token)).toBe('hello');
    expect(provider.current()).toBe(loaded);
  });

  it('runs a source once for three concurrent loads and returns one container', async () => {
    const provider = new ContainerProvider();
    const source = countingSource({ items: [] });
    provider.use('shell', source);

    const loads = await Promise.all([
      provider.load('shell'),
      provider.load('shell'),
      provider.load('shell'),
    ]);

    expect(source.calls()).toBe(1);
    expect(loads[1]).toBe(loads[0]);
    expect(loads[2]).toBe(loads[0]);
  });

  it('resolves the shell load while a rejecting user source rejects its own load', async () => {
    const provider = new ContainerProvider();
    const failure = new Error('remote registrar failed');
    provider.use('shell', countingSource({ items: [] }));
    provider.use('user', rejectingSource(failure));

    const [shell, user] = await Promise.allSettled([provider.load('shell'), provider.load('user')]);
    const reason = user.status === 'rejected' ? (user.reason as unknown) : null;

    expect(shell.status).toBe('fulfilled');
    expect(reason).toBeInstanceOf(RemoteLoadError);
    expect(reason).toMatchObject({
      name: 'RemoteLoadError',
      message: 'Remote user failed to load',
      remote: 'user',
      cause: failure,
    });
    expect(recoveryStrategyDetector.classify(reason)).toBe(reason);
    expect(recoveryStrategyDetector.classify(reason).strategy).toBe('reload');
  });

  it('leaves a failed shell source error as it was thrown', async () => {
    const provider = new ContainerProvider();
    const failure = new Error('shell registrar failed');
    provider.use('shell', rejectingSource(failure));

    await expect(provider.load('shell')).rejects.toBe(failure);
  });

  it('forgets a failed load so the next load runs the source again', async () => {
    const provider = new ContainerProvider();
    const failure = new Error('chunk failed');
    const load = jest
      .fn<Promise<ModuleRegistrarSet>, []>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ items: [] });
    provider.use('shell', { load });

    await expect(provider.load('shell')).rejects.toBe(failure);
    await expect(provider.load('shell')).resolves.toBeDefined();

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('rejects a load of a name no source was registered under', async () => {
    await expect(new ContainerProvider().load('user')).rejects.toThrow(
      'no registrar source named user'
    );
  });

  it('exports one shared holder instance that starts unloaded', async () => {
    const module = await loadIsolated(async () => import('@/platform/lib/di/container-provider'));

    expect(module.default).toBeInstanceOf(module.ContainerProvider);
    expect(() => module.default.current()).toThrow('container not loaded');
  });
});

interface OrderedHolder {
  use(name: string, source: RegistrarSource): void;
  load(name: string): Promise<DependencyContainer>;
}

class TsyringeFirstHolder implements OrderedHolder {
  private source: RegistrarSource = { load: async () => ({ items: [] }) };

  public use(_name: string, source: RegistrarSource): void {
    this.source = source;
  }

  public async load(): Promise<DependencyContainer> {
    const { container } = await import('tsyringe');
    const registrars = await this.source.load();
    registrars.items.forEach((registrar) => registrar.register(container));
    return container;
  }
}

const recordLoadOrder = async (create: () => Promise<OrderedHolder>): Promise<string[]> => {
  const order: string[] = [];
  jest.doMock('tsyringe', () => {
    order.push('tsyringe evaluated');
    return jest.requireActual<typeof import('tsyringe')>('tsyringe');
  });
  await loadIsolated(async () => {
    const holder = await create();
    holder.use('shell', {
      load: async (): Promise<ModuleRegistrarSet> => {
        order.push('source settled');
        return { items: [] };
      },
    });
    await holder.load('shell');
  });
  return order;
};

describe('ContainerProvider load order (R5-7)', () => {
  afterEach(() => jest.dontMock('tsyringe'));

  it('settles the source before it evaluates the tsyringe module', async () => {
    const order = await recordLoadOrder(async () => {
      const { ContainerProvider: Isolated } = await import('@/platform/lib/di/container-provider');
      return new Isolated();
    });

    expect(order).toEqual(['source settled', 'tsyringe evaluated']);
  });

  it('fails the same check for a holder copy that imports tsyringe first', async () => {
    const order = await recordLoadOrder(async () => new TsyringeFirstHolder());

    expect(order).not.toEqual(['source settled', 'tsyringe evaluated']);
    expect(order).toEqual(['tsyringe evaluated', 'source settled']);
  });
});
