import type { SessionRefreshResult } from '@vilnacrm/platform-module/session/types';

export interface SessionRefreshFlight {
  readonly refreshToken: string | null;
  readonly request: Promise<SessionRefreshResult>;
}
