import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import type {
  NotificationOutletState,
  ShownNotificationSet,
} from '@vilnacrm/crm-platform/notifications/types';

export default function useShownNotifications(): ShownNotificationSet {
  return useNotificationOutletStore((state: NotificationOutletState) => state.shown);
}
