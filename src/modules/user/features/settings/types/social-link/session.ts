import type { ProtectedSession } from '@/routes/types/protected-outlet-context';

export interface SocialLinkSessionState {
  readonly token: string | null;
}

export type SocialLinkSessionEnder = Pick<ProtectedSession, 'token' | 'rejected'>;

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
