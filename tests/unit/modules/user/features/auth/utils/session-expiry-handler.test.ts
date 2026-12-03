import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { AuthStoresModule } from '@auth/types/session/session-refresh-loaders';
import accessTokenExpiryParser from '@auth/utils/access-token-expiry-parser';
import SessionExpiryHandler from '@auth/utils/session-expiry-handler';

const FALLBACK_DELAY = 14 * 60_000;

interface Harness {
  readonly handler: SessionExpiryHandler;
  readonly storesLoad: jest.Mock;
  readonly tokensLoad: jest.Mock;
  readonly resolve: jest.Mock;
  readonly refresh: jest.Mock;
}

const harness = (): Harness => {
  const refresh = jest.fn().mockResolvedValue({ kind: 'transient' });
  const resolve = jest.fn().mockResolvedValue({ refresh });
  class FakeProviderLoader {
    public resolve = resolve;
  }
  const storesLoad = jest.fn().mockResolvedValue({
    AuthProviderLoader: FakeProviderLoader,
  } as unknown as AuthStoresModule);
  const tokensLoad = jest.fn().mockResolvedValue({ default: AUTH_TOKENS });
  const handler = new SessionExpiryHandler({
    loaders: { stores: { load: storesLoad }, tokens: { load: tokensLoad } },
    expiry: accessTokenExpiryParser,
  });
  return { handler, storesLoad, tokensLoad, resolve, refresh };
};

describe('SessionExpiryHandler', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads the stores and token chunks only when the refresh falls due', async () => {
    const h = harness();

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY - 1);
    expect(h.storesLoad).not.toHaveBeenCalled();
    expect(h.tokensLoad).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(h.storesLoad).toHaveBeenCalledTimes(1);
    expect(h.tokensLoad).toHaveBeenCalledTimes(1);
    expect(h.resolve).toHaveBeenCalledWith(AUTH_TOKENS.SessionTokenProvider);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    h.handler.cancel();
  });

  it.each([
    ['stores', 'storesLoad'],
    ['token', 'tokensLoad'],
  ] as const)(
    'treats a %s chunk that fails to load as transient and retries once',
    async (_label, key) => {
      const h = harness();
      h[key].mockRejectedValueOnce(new Error('chunk failed'));

      h.handler.arm('opaque-access-token');
      await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
      expect(h.refresh).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(15_000);
      expect(h.refresh).toHaveBeenCalledTimes(1);
      h.handler.cancel();
    }
  );
});
