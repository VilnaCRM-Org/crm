import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import OutletActions from '@vilnacrm/crm-platform/notifications/notification-outlet-actions';
import valuesAdapter from '@vilnacrm/crm-platform/notifications/notification-values-adapter';
import type { NotificationDraftSet } from '@vilnacrm/crm-platform/notifications/types';

import type { NotificationsPort } from '../types/notifications-port';

const outletActions = new OutletActions(useNotificationOutletStore, () => Date.now());
const dismiss = outletActions.dismiss.bind(outletActions);
const dismissAll = outletActions.dismissAll.bind(outletActions);
const publishFocus = outletActions.publishFocus.bind(outletActions);
const clear = outletActions.clear.bind(outletActions);

export default function useNotifications(): NotificationsPort {
  const { t } = useTranslation();
  const raise = useCallback(
    (drafts: NotificationDraftSet): void =>
      outletActions.raise(drafts, (key, values) => t(key, valuesAdapter.options(values))),
    [t]
  );

  return useMemo(
    (): NotificationsPort => ({ raise, dismiss, dismissAll, publishFocus, clear }),
    [raise]
  );
}
