import { act, renderHook, waitFor } from '@testing-library/react';

import sessionSignOutHandler from '@/platform/features/session/utils/session-sign-out-handler';
import sessionStore from '@vilnacrm/platform-module/session';
import useSignOut from '@vilnacrm/platform-module/session/use-sign-out';

import { buildToken } from '../../../utils/builders';
import resetPlatformStores from '../../../utils/reset-platform-stores';

describe('useSignOut', () => {
  beforeEach(() => resetPlatformStores());
  afterEach(() => {
    jest.restoreAllMocks();
    act(() => resetPlatformStores());
  });

  it('starts with no sign-out in progress', () => {
    const { result } = renderHook(() => useSignOut());

    expect(result.current.signedOut).toBe(false);
  });

  it('marks the sign-out at once and ends the session through the sign-out handler', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });
    const run = jest.spyOn(sessionSignOutHandler, 'run');
    const { result } = renderHook(() => useSignOut());

    act(() => {
      result.current.signOut();
    });

    expect(result.current.signedOut).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.contexts[0]).toBe(sessionSignOutHandler);
    await waitFor(() => expect(sessionStore.token()).toBeNull());
    expect(result.current.signedOut).toBe(true);
  });

  it('signs out once for activations repeated while the sign-out is pending', async () => {
    sessionStore.establish({ token: buildToken(), refreshToken: null });
    const run = jest.spyOn(sessionSignOutHandler, 'run');
    const { result } = renderHook(() => useSignOut());
    const { signOut } = result.current;

    act(() => {
      signOut();
      signOut();
      result.current.signOut();
    });
    await waitFor(() => expect(sessionStore.token()).toBeNull());
    act(() => result.current.signOut());

    expect(run).toHaveBeenCalledTimes(1);
  });
});
