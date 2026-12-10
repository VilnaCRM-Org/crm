import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import type {
  NotificationAnnouncement,
  NotificationOutletState,
} from '@vilnacrm/platform-module/notifications/types';

export default function useNotificationAnnouncement(): NotificationAnnouncement {
  return useNotificationOutletStore((state: NotificationOutletState) => state.announcement);
}
