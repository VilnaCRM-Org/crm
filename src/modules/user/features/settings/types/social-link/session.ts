import type { ProtectedSession } from '@vilnacrm/platform-module/routes';

export type SocialLinkSessionEnder = Pick<ProtectedSession, 'token' | 'rejected'>;

export interface SocialLinkSession {
  token(): string | null;
}
