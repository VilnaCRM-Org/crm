import expiryParser from '@/platform/features/session/transformers/access-token-expiry-parser';
import SessionExpiryHandler from '@/platform/features/session/utils/session-expiry-handler';

import { buildAccessToken } from '../../../utils/builders';

const FALLBACK_DELAY = 14 * 60_000;
const RETRY_DELAY = 15_000;
const LEAD = 60_000;

interface Harness {
  readonly handler: SessionExpiryHandler;
  readonly refresh: jest.Mock;
  readonly session: { refresh: jest.Mock };
}

const harness = (): Harness => {
  const refresh = jest.fn().mockResolvedValue('transient');
  const session = { refresh };
  const handler = new SessionExpiryHandler({ session, expiry: expiryParser });
  return { handler, refresh, session };
};

describe('SessionExpiryHandler', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00.000Z') });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('refreshes through the session only when the refresh falls due', async () => {
    const h = harness();

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(h.refresh.mock.contexts[0]).toBe(h.session);
    h.handler.cancel();
  });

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

  it('keeps retrying a transient failure every retry delay until it settles', async () => {
    const h = harness();
    h.refresh
      .mockResolvedValueOnce('transient')
      .mockResolvedValueOnce('transient')
      .mockResolvedValueOnce('refreshed');

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(RETRY_DELAY - 1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(h.refresh).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(RETRY_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(3);

    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(3);
  });

  it.each(['refused', 'refreshed'])('does not retry a %s refresh', async (kind) => {
    const h = harness();
    h.refresh.mockResolvedValue(kind);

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

    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('schedules no retry when cancelled while a transient refresh runs', async () => {
    const h = harness();
    let settle: (value: string) => void = () => undefined;
    h.refresh.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      })
    );

    h.handler.arm('opaque-access-token');
    await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    h.handler.cancel();
    settle('transient');
    await jest.advanceTimersByTimeAsync(2 * RETRY_DELAY);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
});
