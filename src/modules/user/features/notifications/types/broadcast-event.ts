import type { NotificationRecordDraft } from './notification-record';

export interface BroadcastEvent {
  readonly id: string;
  readonly draft: NotificationRecordDraft;
}

export interface BroadcastEventReader {
  readonly type: string;
  parse(text: string): BroadcastEvent | null;
}

export type BroadcastEventReceiver = (draft: NotificationRecordDraft) => void;

export interface BroadcastRecorder {
  readonly received: number;
  readonly receive: BroadcastEventReceiver;
}

export type BroadcastEventStop = () => void;

export interface BroadcastEventClientOptions {
  readonly base: string;
  readonly parser: BroadcastEventReader;
  readonly receive: BroadcastEventReceiver;
}
