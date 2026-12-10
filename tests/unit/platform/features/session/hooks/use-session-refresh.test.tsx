import { act, renderHook } from '@testing-library/react';

import useSessionState from '@/platform/features/session/hooks/use-session-state';
import sessionStore from '@vilnacrm/platform-module/session';
import type { SessionRefreshKind } from '@vilnacrm/platform-module/session/types';
import useSessionRefresh from '@vilnacrm/platform-module/session/use-session-refresh';

import { buildToken } from '../../../utils/builders';
import resetPlatformStores from '../../../utils/reset-platform-stores';

const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);
const MINUTE = 60_000;
const FALLBACK_DELAY = 14 * MINUTE;
const RETRY_DELAY = 15_000;
const FLOOR_DELAY = 15_000;

const base64Url = (value: string): string =>
  btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const expiringIn = (ms: number): string =>
  `${base64Url('{"alg":"RS256"}')}.${base64Url(JSON.stringify({ exp: (NOW + ms) / 1000 }))}.sig`;

interface Harness {
  readonly refresh: jest.Mock;
  readonly unmount: () => void;
}

const mount = (
  token: string | null,
  refreshToken: string | null = buildToken(),
  outcome: SessionRefreshKind = 'refused'
): Harness => {
  act(() => {
    useSessionState.setState({ token, refreshToken });
  });
  const refresh = jest.fn().mockResolvedValue(outcome);
  sessionStore.provide({ refresh, signOut: jest.fn().mockResolvedValue(undefined) });
  const { unmount } = renderHook(() => useSessionRefresh());
  return { refresh, unmount };
};

const advance = async (ms: number): Promise<void> => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  resetPlatformStores();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useSessionRefresh scheduling', () => {
  it('refreshes one minute before the access token expires', async () => {
    const h = mount(expiringIn(5 * MINUTE));

    await advance(4 * MINUTE - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await advance(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(h.refresh).toHaveBeenCalledWith();
  });

  it('falls back to the 900-second TTL when the token carries no readable exp', async () => {
    const h = mount('mock-access-token');

    await advance(FALLBACK_DELAY - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await advance(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it('never waits longer than the TTL even when exp lies further out', async () => {
    const h = mount(expiringIn(60 * MINUTE));

    await advance(FALLBACK_DELAY - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await advance(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['already expired', -MINUTE],
    ['inside the lead minute', 30_000],
  ])('waits only the 15-second floor when the token is %s', async (_label, expiresIn) => {
    const h = mount(expiringIn(expiresIn));

    await advance(FLOOR_DELAY - 1);
    expect(h.refresh).not.toHaveBeenCalled();

    await advance(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no refresh token', buildToken(), null],
    ['no access token', null, buildToken()],
  ])('schedules nothing for a session with %s', async (_label, token, refreshToken) => {
    const h = mount(token, refreshToken);

    await advance(60 * MINUTE);

    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('reschedules from the new token when the session rotates', async () => {
    const h = mount(expiringIn(5 * MINUTE));
    await advance(2 * MINUTE);

    act(() => {
      useSessionState.setState({ token: expiringIn(12 * MINUTE), refreshToken: buildToken() });
    });

    await advance(4 * MINUTE);
    expect(h.refresh).not.toHaveBeenCalled();

    await advance(5 * MINUTE);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it('cancels the pending refresh on sign-out', async () => {
    const h = mount(expiringIn(5 * MINUTE));

    act(() => {
      useSessionState.setState({ token: null, refreshToken: null });
    });
    await advance(60 * MINUTE);

    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('cancels the pending refresh on unmount', async () => {
    const h = mount(expiringIn(5 * MINUTE));

    h.unmount();
    await advance(60 * MINUTE);

    expect(h.refresh).not.toHaveBeenCalled();
  });
});

describe('useSessionRefresh failures', () => {
  it('retries a transient failure every fifteen seconds until it settles', async () => {
    const h = mount(expiringIn(MINUTE), buildToken(), 'transient');

    await advance(FLOOR_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(1);

    await advance(RETRY_DELAY - 1);
    expect(h.refresh).toHaveBeenCalledTimes(1);

    await advance(1);
    expect(h.refresh).toHaveBeenCalledTimes(2);

    h.refresh.mockResolvedValue('refused');
    await advance(RETRY_DELAY);
    expect(h.refresh).toHaveBeenCalledTimes(3);

    await advance(60 * MINUTE);
    expect(h.refresh).toHaveBeenCalledTimes(3);
  });

  it.each<[string, SessionRefreshKind]>([
    ['refused', 'refused'],
    ['refreshed', 'refreshed'],
  ])('never retries a %s refresh', async (_label, outcome) => {
    const h = mount(expiringIn(MINUTE), buildToken(), outcome);

    await advance(60 * MINUTE);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it('answers refused and arms no retry while no renewer is provided', async () => {
    act(() => {
      useSessionState.setState({ token: expiringIn(MINUTE), refreshToken: buildToken() });
    });
    renderHook(() => useSessionRefresh());

    await advance(FLOOR_DELAY);
    await expect(sessionStore.rejected(sessionStore.token())).resolves.toBe('refused');
    await advance(60 * MINUTE);

    expect(sessionStore.token()).not.toBeNull();
  });

  it('drops the retry when the session ends before it fires', async () => {
    const h = mount(expiringIn(MINUTE), buildToken(), 'transient');
    await advance(FLOOR_DELAY);

    h.unmount();
    await advance(60 * MINUTE);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it('arms no retry when the session ended while the refresh was in flight', async () => {
    const h = mount(expiringIn(MINUTE));
    let settle: (result: SessionRefreshKind) => void = () => undefined;
    h.refresh.mockReturnValue(
      new Promise<SessionRefreshKind>((resolve) => {
        settle = resolve;
      })
    );
    await advance(FLOOR_DELAY);

    h.unmount();
    settle('transient');
    await advance(60 * MINUTE);

    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
});
