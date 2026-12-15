import type useAuthStoreHook from '@auth/stores/use-auth-store';
import type { AuthActions } from '@auth/types/auth-store';
import { buildUser } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { ObservabilityCore } from '@vilnacrm/platform-module/observability';

const resolveMock = jest.fn();

jest.mock('@vilnacrm/platform-module/di/container', () => ({
  __esModule: true,
  default: {
    load: async (): Promise<unknown> => ({
      resolve: (token: unknown): unknown => resolveMock(token),
    }),
  },
}));

const LOAD_FAILURE = {
  kind: 'network',
  displayMessage: 'Failed to load the authentication service. Please try again.',
  retryable: true,
};
const CONSOLE_MESSAGE = 'Auth module failed to load; surfacing retryable error to the user.';
const CAPTURE_CONTEXT = { source: 'auth:module-load' };

const registration = buildUser();

interface Loaded {
  authActions: AuthActions;
  useAuthStore: typeof useAuthStoreHook;
  observability: ObservabilityCore;
}

const loadBarrel = (): Promise<Loaded> =>
  loadIsolated(async () => {
    const observability = (await import('@vilnacrm/platform-module/observability')).default;
    const barrel = (await import('@auth/stores')) as unknown as Omit<Loaded, 'observability'>;
    return { ...barrel, observability };
  });

describe('deferred auth actions load-failure diagnostics', () => {
  let consoleSpy: jest.SpyInstance;
  const failure = new Error('chunk load failed');

  beforeEach(() => {
    resolveMock.mockReset();
    resolveMock.mockImplementation(() => {
      throw failure;
    });
    consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('surfaces the retryable load-failure error verbatim on registration', async () => {
    const { authActions, useAuthStore } = await loadBarrel();

    await authActions.registerUser(registration);

    expect(useAuthStore.getState().registerError).toEqual(LOAD_FAILURE);
    expect(useAuthStore.getState().registerLoading).toBe(false);
  });

  it('logs the load failure with its diagnostic message and the raw cause', async () => {
    const { authActions } = await loadBarrel();

    await authActions.registerUser(registration);

    expect(consoleSpy).toHaveBeenCalledWith(CONSOLE_MESSAGE, failure);
  });

  it('reports the load failure to observability with the auth module-load source', async () => {
    const { authActions, observability } = await loadBarrel();
    const captureSpy = jest
      .spyOn(observability, 'captureError')
      .mockImplementation(() => undefined);

    await authActions.registerUser(registration);

    expect(captureSpy).toHaveBeenCalledWith(failure, CAPTURE_CONTEXT);
  });

  it('leaves the state untouched by diagnostics when the graph loads', async () => {
    const { authActions, useAuthStore, observability } = await loadBarrel();
    const captureSpy = jest
      .spyOn(observability, 'captureError')
      .mockImplementation(() => undefined);
    resolveMock.mockReturnValue({
      register: jest.fn().mockResolvedValue(undefined),
    });

    await authActions.registerUser(registration);

    expect(useAuthStore.getState().registerError).toBeNull();
    expect(captureSpy).not.toHaveBeenCalled();
    expect(consoleSpy).not.toHaveBeenCalled();
  });
});
