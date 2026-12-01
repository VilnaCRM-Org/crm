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
