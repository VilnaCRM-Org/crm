export interface SessionGrant {
  readonly token: string;
  readonly refreshToken: string | null;
  readonly email?: string | undefined;
}

export interface SessionRefreshedOutcome {
  readonly kind: 'refreshed';
  readonly token: string;
  readonly refreshToken: string;
}

export interface SessionRefreshRefusedOutcome {
  readonly kind: 'refused';
}

export interface SessionRefreshTransientOutcome {
  readonly kind: 'transient';
}

export type SessionRefreshResult =
  SessionRefreshedOutcome | SessionRefreshRefusedOutcome | SessionRefreshTransientOutcome;

export type SessionRefreshKind = SessionRefreshResult['kind'];
