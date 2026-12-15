import type { AuthProviderLoader } from '@auth/stores';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { ObservabilityCore } from '@vilnacrm/platform-module/observability';

const resolveMock = jest.fn();
const loadMock = jest.fn<Promise<unknown>, [string]>();

jest.mock('@vilnacrm/platform-module/di/container', () => ({
  __esModule: true,
  default: { load: (name: string): Promise<unknown> => loadMock(name) },
}));

interface Loaded {
  readonly loader: AuthProviderLoader;
  readonly observability: ObservabilityCore;
}

const load = (): Promise<Loaded> =>
  loadIsolated(async () => {
    const observability = (await import('@vilnacrm/platform-module/observability')).default;
    const { AuthProviderLoader: Loader } = await import('@auth/stores');
    return { loader: new Loader(), observability };
  });

describe('AuthProviderLoader', () => {
  const token = Symbol('Provider');
  const provider = { name: 'provider' };

  beforeEach(() => {
    jest.resetModules();
    resolveMock.mockReset().mockReturnValue(provider);
    loadMock.mockReset().mockResolvedValue({
      resolve: (requested: unknown): unknown => resolveMock(requested),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loads the shell container and resolves the token on every call', async () => {
    const { loader } = await load();

    await expect(loader.resolve(token)).resolves.toBe(provider);
    await expect(loader.resolve(token)).resolves.toBe(provider);

    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(loadMock).toHaveBeenCalledWith('shell');
    expect(resolveMock).toHaveBeenCalledTimes(2);
    expect(resolveMock).toHaveBeenCalledWith(token);
  });

  it('asks the holder again after a failed load', async () => {
    const failure = new Error('container failed');
    loadMock.mockRejectedValueOnce(failure);
    const { loader, observability } = await load();
    jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);
    const consoleError = jest.spyOn(console, 'error');

    await expect(loader.resolve(token)).rejects.toBe(failure);
    await expect(loader.resolve(token)).resolves.toBe(provider);

    expect(loadMock).toHaveBeenCalledTimes(2);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('captures a final load failure once with the provider-load source', async () => {
    const failure = new Error('container failed');
    loadMock.mockRejectedValue(failure);
    const { loader, observability } = await load();
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);

    await expect(loader.resolve(token)).rejects.toBe(failure);

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:provider-load' });
  });

  it('reports a sign-in chunk load failure once under the sign-in-load source', async () => {
    const failure = new Error('processor chunk failed');
    const { loader, observability } = await load();
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);

    loader.reportLoadFailure(failure);

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:sign-in-load' });
  });

  it('captures a resolve failure once under provider-resolve and keeps the container', async () => {
    const failure = new Error('Attempted to resolve unregistered dependency token');
    resolveMock.mockImplementationOnce(() => {
      throw failure;
    });
    const { loader, observability } = await load();
    const capture = jest.spyOn(observability, 'captureError').mockImplementation(() => undefined);

    await expect(loader.resolve(token)).rejects.toBe(failure);
    await expect(loader.resolve(token)).resolves.toBe(provider);

    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:provider-resolve' });
    expect(loadMock).toHaveBeenCalledTimes(2);
  });
});
