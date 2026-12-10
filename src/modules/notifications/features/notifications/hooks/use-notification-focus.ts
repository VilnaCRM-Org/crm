import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import type {
  NotificationFocusReturn,
  NotificationOutletState,
} from '@vilnacrm/platform-module/notifications/types';

export default function useNotificationFocus(): NotificationFocusReturn | null {
  return useNotificationOutletStore((state: NotificationOutletState) => state.focus);
}
