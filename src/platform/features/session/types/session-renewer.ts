import type { SessionRefreshKind } from './session-grant';

export interface SessionRenewer {
  refresh(): Promise<SessionRefreshKind>;
  signOut(token: string): Promise<void>;
}
