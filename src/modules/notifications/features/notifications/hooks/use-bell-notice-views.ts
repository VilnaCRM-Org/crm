import { type RefObject, useCallback } from 'react';

import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import type {
  NotificationViewsOptions,
  NotificationView,
  NotificationViewSet,
} from '@vilnacrm/platform-module/notifications/types';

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
