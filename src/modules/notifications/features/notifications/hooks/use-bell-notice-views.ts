import { type RefObject, useCallback } from 'react';

import type { NotificationViewsOptions } from '@vilnacrm/crm-platform/hooks/types';
import useNotifications from '@vilnacrm/crm-platform/hooks/use-notifications';
import type {
  NotificationView,
  NotificationViewSet,
} from '@vilnacrm/crm-platform/notifications/types';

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
