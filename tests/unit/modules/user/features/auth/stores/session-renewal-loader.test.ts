import AUTH_TOKENS from '@/modules/user/config/tokens';
import { AuthProviderLoader } from '@auth/stores';
import sessionRenewalLoader from '@auth/stores/session-renewal-loader';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import sessionStore from '@vilnacrm/crm-platform/session';

const resolving = (provider: object): jest.SpyInstance =>
  jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockResolvedValue(provider);

describe('sessionRenewalLoader', () => {
  afterEach(() => {
    resetClientStores();
    jest.restoreAllMocks();
  });

  it('reads the token the platform session holds now', () => {
    const token = buildToken();
    sessionStore.establish({ token, refreshToken: null });

    expect(sessionRenewalLoader.token()).toBe(token);
  });

  it('hands a rejected token to the session token provider off the container', async () => {
    const token = buildToken();
    const rejected = jest.fn().mockResolvedValue('refreshed');
    const resolve = resolving({ rejected });

    await expect(sessionRenewalLoader.rejected(token)).resolves.toBe('refreshed');

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(rejected).toHaveBeenCalledWith(token);
  });

  it('reports nothing when the provider answers', async () => {
    resolving({ refresh: jest.fn().mockResolvedValue({ kind: 'transient' }) });
    const capture = jest.spyOn(observabilityCore, 'captureError');

    await expect(sessionRenewalLoader.refresh()).resolves.toBe('transient');
    expect(capture).not.toHaveBeenCalled();
  });

  it('refreshes through the session token provider and reports its kind', async () => {
    const refresh = jest.fn().mockResolvedValue({ kind: 'refused' });
    const resolve = resolving({ refresh });

    await expect(sessionRenewalLoader.refresh()).resolves.toBe('refused');

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['rejected', (): Promise<string> => sessionRenewalLoader.rejected(buildToken())],
    ['refresh', (): Promise<string> => sessionRenewalLoader.refresh()],
  ])('reports %s as transient when the provider cannot be resolved', async (_name, call) => {
    const failure = new Error('chunk failed');
    jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockRejectedValue(failure);
    const capture = jest
      .spyOn(observabilityCore, 'captureError')
      .mockImplementation(() => undefined);

    await expect(call()).resolves.toBe('transient');
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:session-renewal' });
  });
});
