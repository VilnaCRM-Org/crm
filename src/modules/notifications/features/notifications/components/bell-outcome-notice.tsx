import { type JSX, useCallback } from 'react';

import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import type { NotificationViewsOptions } from '@vilnacrm/platform-module/notifications/types';

import useBellNoticeViews from '../hooks/use-bell-notice-views';
import useNotificationFocus from '../hooks/use-notification-focus';
import type { BellOutcomeNoticeProps } from '../types/components';

import UIBellNotice from './ui-bell-notice';

const NOTICE_VIEWS: NotificationViewsOptions = { timeKey: 'notification_center.time' };

export default function BellOutcomeNotice({ bellRef }: BellOutcomeNoticeProps): JSX.Element {
  const views = useBellNoticeViews(NOTICE_VIEWS, bellRef);
  const focus = useNotificationFocus();
  const { dismiss } = useNotifications();
  const onDismiss = useCallback((id: string): void => dismiss(Number(id)), [dismiss]);

  return (
    <UIBellNotice
      views={views}
      returnFocusRef={focus?.primary ?? bellRef}
      fallbackFocusRef={focus?.fallback ?? bellRef}
      onDismiss={onDismiss}
    />
  );
}
