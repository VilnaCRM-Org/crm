import type { ProtectedSession } from '@vilnacrm/crm-platform/routes';

export interface SocialLinkSessionState {
  readonly token: string | null;
}

export type SocialLinkSessionEnder = Pick<ProtectedSession, 'token' | 'rejected'>;

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
