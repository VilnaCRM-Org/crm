import { act, renderHook } from '@testing-library/react';

import useSessionState from '@/platform/features/session/hooks/use-session-state';
import sessionStore from '@vilnacrm/platform-module/session';
import useSessionToken from '@vilnacrm/platform-module/session/use-session-token';

import resetPlatformStores from '../../../utils/reset-platform-stores';

describe('useSessionToken', () => {
  beforeEach(() => resetPlatformStores());

  it('reads null while signed out', () => {
    const { result } = renderHook(() => useSessionToken());

    expect(result.current).toBeNull();
  });

  it('follows the token through establish and end', () => {
    const { result } = renderHook(() => useSessionToken());

    act(() => sessionStore.establish({ token: 'access', refreshToken: 'refresh' }));
    expect(result.current).toBe('access');

    act(() => sessionStore.end('signed-out'));
    expect(result.current).toBeNull();
  });

  it('skips a render when only a field it does not select changes', () => {
    let commits = 0;
    const { result } = renderHook(() => {
      commits += 1;
      return useSessionToken();
    });
    act(() => sessionStore.establish({ token: 'access', refreshToken: 'refresh' }));
    const settled = commits;

    act(() => useSessionState.setState({ email: 'someone@example.com', refreshToken: 'next' }));
    expect(commits).toBe(settled);

    act(() => sessionStore.establish({ token: 'rotated', refreshToken: 'next' }));
    expect(commits).toBe(settled + 1);
    expect(result.current).toBe('rotated');
  });

  it('stops rendering once unmounted while the store keeps changing', () => {
    let commits = 0;
    const { unmount } = renderHook(() => {
      commits += 1;
      return useSessionToken();
    });
    unmount();
    const atUnmount = commits;

    act(() => sessionStore.establish({ token: 'after-unmount', refreshToken: 'refresh' }));

    expect(sessionStore.token()).toBe('after-unmount');
    expect(commits).toBe(atUnmount);
  });

  it('reads a seeded token', () => {
    sessionStore.seed('seeded');

    const { result } = renderHook(() => useSessionToken());

    expect(result.current).toBe('seeded');
  });
});
