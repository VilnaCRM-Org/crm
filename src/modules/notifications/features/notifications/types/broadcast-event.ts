import type { NotificationRecordDraft } from './notification-record';

export interface BroadcastEvent {
  readonly id: string;
  readonly draft: NotificationRecordDraft;
}

export interface BroadcastEventReader {
  parse(envelope: unknown): BroadcastEvent | null;
}

export type BroadcastEventReceiver = (draft: NotificationRecordDraft) => void;

export interface BroadcastRecorder {
  readonly received: number;
  readonly receive: BroadcastEventReceiver;
}

export type BroadcastEventStop = () => void;
