import type {
  NotificationMessageKey,
  NotificationMessageValues,
  NotificationKind,
} from '@vilnacrm/platform-module/notifications/types';

export interface NotificationRecord {
  readonly id: string;
  readonly kind: NotificationKind;
  readonly messageKey: NotificationMessageKey;
  readonly messageValues?: NotificationMessageValues | undefined;
  readonly createdAt: number;
  readonly read: boolean;
}

export interface NotificationRecordSet {
  readonly items: readonly NotificationRecord[];
}

export interface NotificationRecordDraft {
  readonly kind: NotificationKind;
  readonly messageKey: NotificationMessageKey;
  readonly messageValues?: NotificationMessageValues | undefined;
  readonly createdAt: number;
}

export interface NotificationRecordDraftSet {
  readonly items: readonly NotificationRecordDraft[];
}
