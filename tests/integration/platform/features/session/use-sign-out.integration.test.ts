import { act, renderHook, waitFor } from '@testing-library/react';

import '../../../setup';
import sessionStore from '@vilnacrm/platform-module/session';
import type { SessionRenewer } from '@vilnacrm/platform-module/session/types';
import useSignOut from '@vilnacrm/platform-module/session/use-sign-out';

import { buildToken } from '../../../../unit/platform/utils/builders';
import resetPlatformStores from '../../../../unit/platform/utils/reset-platform-stores';

describe('useSignOut over the platform session and its renewer (integration)', () => {
  afterEach(() => {
    act(() => resetPlatformStores());
  });

  it('signs out through the renewer once for a repeated activation', async () => {
    const token = buildToken();
    const renewer: jest.Mocked<SessionRenewer> = {
      refresh: jest.fn().mockResolvedValue('refreshed'),
      signOut: jest.fn().mockResolvedValue(undefined),
    };
    sessionStore.establish({ token, refreshToken: null });
    sessionStore.provide(renewer);
    const { result } = renderHook(() => useSignOut());

    act(() => {
      result.current.signOut();
      result.current.signOut();
    });

    expect(result.current.signedOut).toBe(true);
    await waitFor(() => expect(sessionStore.token()).toBeNull());
    expect(renewer.signOut).toHaveBeenCalledTimes(1);
    expect(renewer.signOut).toHaveBeenCalledWith(token);
  });
});
