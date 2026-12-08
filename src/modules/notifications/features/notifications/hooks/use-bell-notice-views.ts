import { type RefObject, useCallback } from 'react';

import type { NotificationViewsOptions } from '@/hooks/types/notifications-port';
import useNotifications from '@/hooks/use-notifications';
import type {
  NotificationView,
  NotificationViewSet,
} from '@/lib/notifications/types/notification-view';

import useNotificationViews from './use-notification-views';
import useRetiringNotificationViews from './use-retiring-notification-views';
import useShownNotifications from './use-shown-notifications';

export default function useBellNoticeViews(
  options: NotificationViewsOptions,
  bellRef: RefObject<HTMLElement | null>
): NotificationViewSet {
  const { dismiss } = useNotifications();
  const retire = useCallback((view: NotificationView): void => dismiss(Number(view.id)), [dismiss]);

  return useRetiringNotificationViews(
    useNotificationViews(useShownNotifications(), options),
    retire,
    bellRef
  );
}
