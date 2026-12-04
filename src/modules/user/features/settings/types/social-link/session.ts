import type { SessionRejection } from '@/routes/types/protected-outlet-context';

export interface SocialLinkSessionState {
  readonly token: string | null;
}

export interface SocialLinkSessionEnder {
  token(): string | null;
  rejected(token: string | null): Promise<SessionRejection>;
}

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
