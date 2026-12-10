import { act, renderHook } from '@testing-library/react';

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

  it('reads a seeded token', () => {
    sessionStore.seed('seeded');

    const { result } = renderHook(() => useSessionToken());

    expect(result.current).toBe('seeded');
  });
});
