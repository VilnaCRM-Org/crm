import AUTH_TOKENS from '@/modules/user/config/tokens';
import sessionRenewalAdapter, {
  SessionRenewalAdapter,
} from '@auth/data-providers/session-renewal-adapter';
import { AuthProviderLoader } from '@auth/stores';
import type {
  SessionRenewalResolver,
  SessionRenewalTokens,
} from '@auth/types/session/session-renewal-deps';
import { buildToken } from '@tests/builders';
import observabilityCore from '@vilnacrm/platform-module/observability';

const TOKENS: SessionRenewalTokens = {
  SessionTokenProvider: Symbol('provider'),
  RestSignOutRepository: Symbol('sign-out'),
};

interface Harness {
  readonly adapter: SessionRenewalAdapter;
  readonly loads: jest.Mock;
  readonly resolve: jest.Mock;
}

const harness = (collaborator: object): Harness => {
  const resolve = jest.fn().mockResolvedValue(collaborator);
  const resolver: SessionRenewalResolver = { resolve };
  const loads = jest.fn().mockResolvedValue(resolver);
  const adapter = new SessionRenewalAdapter({
    resolver: loads,
    tokens: jest.fn().mockResolvedValue(TOKENS),
  });
  return { adapter, loads, resolve };
};

describe('SessionRenewalAdapter', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('loads nothing until its first call, then the DI graph once per call', async () => {
    const refresh = jest.fn().mockResolvedValue({ kind: 'refreshed' });
    const h = harness({ refresh });
    expect(h.loads).not.toHaveBeenCalled();

    await expect(h.adapter.refresh()).resolves.toBe('refreshed');

    expect(h.loads).toHaveBeenCalledTimes(1);
    expect(h.resolve).toHaveBeenCalledWith(TOKENS.SessionTokenProvider);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each(['refused', 'transient'])('reports the %s kind of a refresh', async (kind) => {
    const capture = jest.spyOn(observabilityCore, 'captureError');
    const h = harness({ refresh: jest.fn().mockResolvedValue({ kind }) });

    await expect(h.adapter.refresh()).resolves.toBe(kind);
    expect(capture).not.toHaveBeenCalled();
  });

  it('reports a provider it cannot resolve as transient and captures it', async () => {
    const failure = new Error('chunk failed');
    const h = harness({});
    h.resolve.mockRejectedValue(failure);
    const capture = jest
      .spyOn(observabilityCore, 'captureError')
      .mockImplementation(() => undefined);

    await expect(h.adapter.refresh()).resolves.toBe('transient');
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(failure, { source: 'auth:session-renewal' });
  });

  it('signs the given token out through the sign-out repository', async () => {
    const token = buildToken();
    const signOut = jest.fn().mockResolvedValue(undefined);
    const h = harness({ signOut });

    await h.adapter.signOut(token);

    expect(h.resolve).toHaveBeenCalledWith(TOKENS.RestSignOutRepository);
    expect(signOut).toHaveBeenCalledWith(token);
  });

  it('passes a failed server sign-out on to its caller', async () => {
    const h = harness({ signOut: jest.fn().mockRejectedValue(new Error('offline')) });

    await expect(h.adapter.signOut(buildToken())).rejects.toThrow('offline');
  });

  it('resolves through the auth provider loader and the user module tokens', async () => {
    const refresh = jest.fn().mockResolvedValue({ kind: 'refused' });
    const resolve = jest
      .spyOn(AuthProviderLoader.prototype, 'resolve')
      .mockResolvedValue({ refresh });

    await expect(sessionRenewalAdapter.refresh()).resolves.toBe('refused');

    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
  });
});
