import type { SessionRejection } from '../../../types/routing/protected-outlet-context';

import type { SessionRefreshKind } from './session-grant';
import type { SessionRenewer } from './session-renewer';

export interface SessionRenewal {
  provide(renewer: SessionRenewer | null): void;
  refresh(): Promise<SessionRefreshKind>;
  rejected(token: string | null, current: string | null): Promise<SessionRejection>;
  signOut(token: string): Promise<void>;
}
