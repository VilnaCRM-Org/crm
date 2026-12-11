import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import type {
  NotificationOutletState,
  ShownNotificationSet,
} from '@vilnacrm/platform-module/notifications/types';

export default function useShownNotifications(): ShownNotificationSet {
  return useNotificationOutletStore((state: NotificationOutletState) => state.shown);
}
