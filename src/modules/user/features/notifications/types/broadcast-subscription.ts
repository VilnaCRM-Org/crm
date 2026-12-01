export interface BroadcastSubscriptionUrlOptions {
  readonly base: string;
  readonly type: string;
}

export interface BroadcastSubscriptionAddress {
  resolve(cursor: string): string;
}
