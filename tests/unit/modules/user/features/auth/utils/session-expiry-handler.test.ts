import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { AuthStoresModule } from '@auth/types/session/session-refresh-loaders';
import accessTokenExpiryParser from '@auth/utils/access-token-expiry-parser';
import SessionExpiryHandler from '@auth/utils/session-expiry-handler';
import { buildAccessToken } from '@tests/builders';

const FALLBACK_DELAY = 14 * 60_000;
const RETRY_DELAY = 15_000;
const LEAD = 60_000;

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
    jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00.000Z') });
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

  it.each([
    ['five minutes', 300, 300_000 - LEAD],
    ['thirty minutes, capped at the session length', 1800, FALLBACK_DELAY],
    ['thirty seconds, floored at the retry delay', 30, RETRY_DELAY],
  ])('refreshes a token that expires in %s on time', async (_label, seconds, due) => {
    const h = harness();

    h.handler.arm(buildAccessToken(seconds));
    await jest.advanceTimersByTimeAsync(due - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    h.handler.cancel();
  });

  it('retries a transient failure once and then stops', async () => {
    const h = harness();

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(RETRY_DELAY - 1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(h.refresh).toHaveBeenCalledTimes(2);

    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(2);
  });

  it.each(['refused', 'refreshed'])('does not retry a %s refresh', async (kind) => {
    const h = harness();
    h.refresh.mockResolvedValue({ kind });

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes nothing once cancelled before the refresh falls due', async () => {
    const h = harness();

    h.handler.arm('opaque-access-token');
    h.handler.cancel();
    await jest.advanceTimersByTimeAsync(2 * FALLBACK_DELAY);

    expect(h.storesLoad).not.toHaveBeenCalled();
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('schedules no retry when cancelled while a transient refresh runs', async () => {
    const h = harness();
    let settle: (value: { kind: string }) => void = () => undefined;
    h.refresh.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    h.handler.cancel();
    settle({ kind: 'transient' });
    await jest.advanceTimersByTimeAsync(2 * RETRY_DELAY);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
});
