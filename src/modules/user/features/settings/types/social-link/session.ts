import type { ProtectedSession } from '@vilnacrm/crm-platform/routes';

export type SocialLinkSessionEnder = Pick<ProtectedSession, 'token' | 'rejected'>;

export interface SocialLinkSession {
  token(): string | null;
}
