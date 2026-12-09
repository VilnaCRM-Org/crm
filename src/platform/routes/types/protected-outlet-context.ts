import type { ReactNode } from 'react';

export interface ProtectedOutletContext {
  readonly signOut: () => void;
  readonly banner?: ReactNode | undefined;
}

export type SignOutContext = Pick<ProtectedOutletContext, 'signOut'>;

export type SessionRejection = 'refreshed' | 'refused' | 'transient';

export interface ProtectedSession {
  token(): string | null;
  rejected(token: string | null): Promise<SessionRejection>;
}

export type RejectableSession = Pick<ProtectedSession, 'rejected'>;

export interface ProtectedSessionContext extends ProtectedOutletContext {
  readonly session: ProtectedSession;
}
