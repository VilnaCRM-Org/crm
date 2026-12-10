import type { Ref } from 'react';

import type {
  NotificationKind,
  NotificationView,
  NotificationViewAction,
} from '@vilnacrm/platform-module/notifications/types';

export type NotificationIconKind = NotificationKind | 'close';

export interface NotificationIconProps {
  readonly kind: NotificationIconKind;
}

export type NotificationClose = (id: string) => void;

export interface UINotificationContentProps {
  readonly view: NotificationView;
  readonly onClose: NotificationClose;
  readonly closeRef?: Ref<HTMLButtonElement> | undefined;
}

export interface NotificationContentTextProps {
  readonly view: NotificationView;
  readonly messageId: string;
}

export interface NotificationContentActionProps {
  readonly action: NotificationViewAction;
}

export interface NotificationContentCloseProps {
  readonly id: string;
  readonly describedBy: string;
  readonly closeRef?: Ref<HTMLButtonElement> | undefined;
  readonly onClose: NotificationClose;
}
