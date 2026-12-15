import type { AccessTokenExpiryParser } from '../transformers/access-token-expiry-parser';

import type { SessionRefreshKind } from './session-grant';

export interface SessionRefresher {
  refresh(): Promise<SessionRefreshKind>;
}

export interface SessionExpiryHandlerDeps {
  readonly session: SessionRefresher;
  readonly expiry: AccessTokenExpiryParser;
}
