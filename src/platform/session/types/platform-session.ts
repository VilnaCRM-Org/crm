import type { SessionEnd } from './session-end';
import type { SessionGrant } from './session-grant';

export type SessionListener = () => void;

export type SessionUnsubscribe = () => void;

export interface PlatformSession {
  token(): string | null;
  refreshToken(): string | null;
  subscribe(listener: SessionListener): SessionUnsubscribe;
  establish(grant: SessionGrant): void;
  end(reason: SessionEnd): void;
  seed(token: string | null): void;
}
