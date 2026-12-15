import type { BroadcastEvent, BroadcastEventReceiver } from './broadcast-event';

export interface BroadcastSubscriptionUrlOptions {
  readonly base: string;
  readonly type: string;
}

export interface BroadcastSubscriptionAddress {
  resolve(cursor: string): string;
}

export interface BroadcastRefusal {
  readonly code: string;
  readonly propertyPath: string | undefined;
  readonly violation: string | undefined;
}

export interface BroadcastResult {
  readonly refusal?: BroadcastRefusal;
  readonly event: BroadcastEvent | null;
}

export interface BroadcastResultReader {
  parse(text: string): BroadcastResult;
}

export type BroadcastRefusalReceiver = (refusal: BroadcastRefusal) => void;

export interface BroadcastEventClientOptions {
  readonly address: BroadcastSubscriptionAddress;
  readonly results: BroadcastResultReader;
  readonly receive: BroadcastEventReceiver;
  readonly refuse: BroadcastRefusalReceiver;
}
