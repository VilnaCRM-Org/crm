import { act, renderHook } from '@testing-library/react';
import { createRef } from 'react';

import useNotificationFocus from '@notifications/hooks/use-notification-focus';
import useShownNotifications from '@notifications/hooks/use-shown-notifications';
import { buildNotificationDraftSet } from '@tests/builders/notification-draft';
import resetShellPlatformStores from '@tests/utils/reset-shell-platform-stores';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import OutletActions from '@vilnacrm/platform-module/notifications/notification-outlet-actions';

const actions = new OutletActions(useNotificationOutletStore, () => 5);
const identity = (key: string): string => key;

describe('notification reader hooks', () => {
  beforeEach(() => resetShellPlatformStores());

  it('useShownNotifications returns the stored shown set and keeps it on unrelated changes', () => {
    const { result } = renderHook(() => useShownNotifications());
    const initial = result.current;
    expect(initial).toBe(useNotificationOutletStore.getState().shown);

    act(() => useNotificationOutletStore.setState({ revision: 9 }));
    expect(result.current).toBe(initial);

    act(() => actions.raise(buildNotificationDraftSet(2), identity));
    expect(result.current).not.toBe(initial);
    expect(result.current.items).toHaveLength(2);
  });

  it('useNotificationFocus returns the published focus and keeps it on unrelated changes', () => {
    const { result } = renderHook(() => useNotificationFocus());
    expect(result.current).toBeNull();
    const published = { primary: createRef<HTMLElement>() };

    act(() => actions.publishFocus(published));
    const afterPublish = result.current;
    expect(afterPublish).toBe(published);

    act(() => useNotificationOutletStore.setState({ revision: 9 }));
    expect(result.current).toBe(afterPublish);

    act(() => actions.clear());
    expect(result.current).toBeNull();
  });
});
