import type { SessionRefreshLoaders } from '@auth/types/session/session-refresh-loaders';
import type { AccessTokenExpiryParser } from '@auth/utils/access-token-expiry-parser';

export interface SessionExpiryHandlerDeps {
  readonly loaders: SessionRefreshLoaders;
  readonly expiry: AccessTokenExpiryParser;
}
