import { act, renderHook } from '@testing-library/react';

import useNotificationAnnouncement from '@/hooks/use-notification-announcement';
import NotificationOutletActions from '@/lib/notifications/notification-outlet-actions';
import useNotificationOutletStore from '@/lib/notifications/use-notification-outlet-store';
import { resetClientStores } from '@tests/utils/reset-client-stores';

const actions = new NotificationOutletActions(useNotificationOutletStore, () => 5);
const identity = (key: string): string => key;

describe('useNotificationAnnouncement', () => {
  beforeEach(() => resetClientStores());

  it('useNotificationAnnouncement returns the stored announcement, stable on other changes', () => {
    const { result } = renderHook(() => useNotificationAnnouncement());
    const initial = result.current;
    expect(initial).toEqual({ polite: '', assertive: '' });

    act(() => useNotificationOutletStore.setState({ revision: 9 }));
    expect(result.current).toBe(initial);

    act(() => actions.raise({ items: [{ kind: 'error', messageKey: 'boom' }] }, identity));
    expect(result.current).toBe(useNotificationOutletStore.getState().announcement);
    expect(result.current.assertive).toContain('boom');
  });
});
