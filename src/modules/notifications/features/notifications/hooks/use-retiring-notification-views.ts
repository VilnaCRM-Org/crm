import { type RefObject, useMemo } from 'react';

import type {
  NotificationView,
  NotificationViewSet,
} from '@vilnacrm/platform-module/notifications/types';

import useNotificationFocusReturn from './use-notification-focus-return';

export default function useRetiringNotificationViews(
  views: NotificationViewSet,
  retire: (view: NotificationView) => void,
  lastResort: RefObject<HTMLElement | null>
): NotificationViewSet {
  const focusReturn = useNotificationFocusReturn(lastResort);

  return useMemo(
    (): NotificationViewSet => ({
      items: views.items.map((view): NotificationView => {
        const { action } = view;
        if (action === undefined) return view;

        return {
          ...view,
          action: {
            label: action.label,
            onActivate: (): void => {
              focusReturn();
              retire(view);
              action.onActivate();
            },
          },
        };
      }),
    }),
    [views, focusReturn, retire]
  );
}
