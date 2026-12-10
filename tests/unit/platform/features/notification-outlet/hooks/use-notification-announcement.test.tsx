import { act, renderHook } from '@testing-library/react';

import useSpoken from '@/platform/features/notification-outlet/hooks/use-notification-announcement';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import OutletActions from '@vilnacrm/platform-module/notifications/notification-outlet-actions';

import resetPlatformStores from '../../../utils/reset-platform-stores';

const actions = new OutletActions(useNotificationOutletStore, () => 5);
const identity = (key: string): string => key;

describe('useNotificationAnnouncement', () => {
  beforeEach(() => resetPlatformStores());

  it('useNotificationAnnouncement returns the stored announcement, stable on other changes', () => {
    const { result } = renderHook(() => useSpoken());
    const initial = result.current;
    expect(initial).toEqual({ polite: '', assertive: '' });

    act(() => useNotificationOutletStore.setState({ revision: 9 }));
    expect(result.current).toBe(initial);

    act(() => actions.raise({ items: [{ kind: 'error', messageKey: 'boom' }] }, identity));
    expect(result.current).toBe(useNotificationOutletStore.getState().announcement);
    expect(result.current.assertive).toContain('boom');
  });
});
