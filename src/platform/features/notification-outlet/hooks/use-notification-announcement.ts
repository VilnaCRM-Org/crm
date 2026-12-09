import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import type {
  NotificationAnnouncement,
  NotificationOutletState,
} from '@vilnacrm/crm-platform/notifications/types';

export default function useNotificationAnnouncement(): NotificationAnnouncement {
  return useNotificationOutletStore((state: NotificationOutletState) => state.announcement);
}
