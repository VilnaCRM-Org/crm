import type { ProtectedSession } from '../../../types/routing/protected-outlet-context';

import type { SessionEnd } from './session-end';
import type { SessionGrant } from './session-grant';
import type { SessionRenewer } from './session-renewer';

export type SessionListener = () => void;

export type SessionUnsubscribe = () => void;

export interface PlatformSession extends ProtectedSession {
  refreshToken(): string | null;
  subscribe(listener: SessionListener): SessionUnsubscribe;
  establish(grant: SessionGrant): void;
  end(reason: SessionEnd): void;
  seed(token: string | null): void;
  provide(renewer: SessionRenewer): void;
}
