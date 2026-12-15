import { create } from 'zustand';

import type { NotificationOutletState } from '../types/notification-outlet-state';

import CLEARED_NOTIFICATION_OUTLET from './cleared-notification-outlet';

const useNotificationOutletStore = create<NotificationOutletState>()(() => ({
  ...CLEARED_NOTIFICATION_OUTLET,
}));

export default useNotificationOutletStore;
