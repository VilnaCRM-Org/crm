import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import type {
  NotificationFocusReturn,
  NotificationOutletState,
} from '@vilnacrm/crm-platform/notifications/types';

export default function useNotificationFocus(): NotificationFocusReturn | null {
  return useNotificationOutletStore((state: NotificationOutletState) => state.focus);
}
