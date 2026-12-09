import CLEARED_NOTIFICATION_OUTLET from '@/platform/notifications/cleared-notification-outlet';
import NotificationOutletActions from '@/platform/notifications/notification-outlet-actions';
import loadIsolated from '@tests/unit/utils/isolated-module';
import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';

import { buildNotificationDraftSet } from '../utils/builders';
import resetPlatformStores from '../utils/reset-platform-stores';

describe('useNotificationOutletStore', () => {
  beforeEach(() => resetPlatformStores());

  it('starts from the cleared value in a freshly loaded module', async () => {
    const fresh = await loadIsolated(
      async () => (await import('@vilnacrm/crm-platform/notifications')).default
    );

    expect(fresh.getState()).toEqual({
      shown: { items: [] },
      raised: { items: [] },
      announcement: { polite: '', assertive: '' },
      focus: null,
      revision: 0,
      recorded: 0,
      nextId: 1,
      marked: false,
    });
  });

  it('holds a copy of the cleared value, so the constant itself is never written', () => {
    expect(useNotificationOutletStore.getState()).not.toBe(CLEARED_NOTIFICATION_OUTLET);
    expect(useNotificationOutletStore.getState()).toEqual(CLEARED_NOTIFICATION_OUTLET);
  });

  it('is back to its initial value after resetPlatformStores', () => {
    const actions = new NotificationOutletActions(useNotificationOutletStore, () => 1);
    actions.raise(buildNotificationDraftSet(2), (key) => key);
    actions.publishFocus({ primary: { current: null } });
    expect(useNotificationOutletStore.getState().revision).toBe(1);

    resetPlatformStores();

    expect(useNotificationOutletStore.getState()).toEqual(
      useNotificationOutletStore.getInitialState()
    );
    expect(useNotificationOutletStore.getState()).toEqual(CLEARED_NOTIFICATION_OUTLET);
  });
});
