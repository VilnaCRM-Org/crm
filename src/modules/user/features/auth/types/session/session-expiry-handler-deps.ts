import type { SessionRefreshKind } from '@auth/types/session/session-refresh';
import type { AccessTokenExpiryParser } from '@auth/utils/access-token-expiry-parser';

export interface SessionRefresher {
  refresh(): Promise<SessionRefreshKind>;
}

export interface SessionExpiryHandlerDeps {
  readonly session: SessionRefresher;
  readonly expiry: AccessTokenExpiryParser;
}
