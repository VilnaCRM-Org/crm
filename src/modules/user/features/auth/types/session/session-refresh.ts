import type { SessionRefreshResult } from '@vilnacrm/crm-platform/session/types';

export interface SessionRefreshFlight {
  readonly refreshToken: string | null;
  readonly request: Promise<SessionRefreshResult>;
}
