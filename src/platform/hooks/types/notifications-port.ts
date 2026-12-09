import type {
  NotificationDraftSet,
  NotificationMessageKey,
  NotificationFocusReturn,
} from '@vilnacrm/crm-platform/notifications/types';

export interface NotificationsPort {
  readonly raise: (drafts: NotificationDraftSet) => void;
  readonly dismiss: (id: number) => void;
  readonly dismissAll: () => void;
  readonly publishFocus: (focus: NotificationFocusReturn) => void;
  readonly clear: () => void;
}

export interface NotificationViewsOptions {
  readonly timeKey?: NotificationMessageKey | undefined;
}
