import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import type { NotificationViewsOptions } from '@vilnacrm/crm-platform/hooks/types';
import valuesAdapter from '@vilnacrm/crm-platform/notifications/notification-values-adapter';
import type {
  NotificationMessageKey,
  NotificationView,
  NotificationViewSet,
  ShownNotification,
  ShownNotificationSet,
} from '@vilnacrm/crm-platform/notifications/types';

function toView(
  item: ShownNotification,
  t: TFunction,
  timeKey: NotificationMessageKey | undefined
): NotificationView {
  return {
    id: String(item.id),
    kind: item.kind,
    message: t(item.messageKey, valuesAdapter.options(item.messageValues)),
    action:
      item.action === undefined
        ? undefined
        : { label: t(item.action.labelKey), onActivate: item.action.onActivate },
    time: timeKey === undefined ? undefined : t(timeKey, { value: item.raisedAt }),
  };
}

export default function useNotificationViews(
  set: ShownNotificationSet,
  options?: NotificationViewsOptions
): NotificationViewSet {
  const { t } = useTranslation();
  const timeKey = options?.timeKey;

  return useMemo(
    (): NotificationViewSet => ({ items: set.items.map((item) => toView(item, t, timeKey)) }),
    [set, t, timeKey]
  );
}
