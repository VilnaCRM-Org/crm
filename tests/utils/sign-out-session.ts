import { act, renderHook, waitFor } from '@testing-library/react';

import sessionStore from '@vilnacrm/platform-module/session';
import useSignOut from '@vilnacrm/platform-module/session/use-sign-out';

export async function signOutSession(): Promise<void> {
  const { result, unmount } = renderHook(() => useSignOut());
  act(() => result.current.signOut());
  await waitFor(() => expect(sessionStore.token()).toBeNull());
  unmount();
}

export async function signOutInIsolation(): Promise<void> {
  const isolated = await import('@testing-library/react/pure');
  const { default: useIsolatedSignOut } =
    await import('@vilnacrm/platform-module/session/use-sign-out');
  const { default: session } = await import('@vilnacrm/platform-module/session');
  const { result, unmount } = isolated.renderHook(() => useIsolatedSignOut());
  isolated.act(() => result.current.signOut());
  await isolated.waitFor(() => expect(session.token()).toBeNull());
  unmount();
}
