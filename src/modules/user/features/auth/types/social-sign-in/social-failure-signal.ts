import type { AuthFailureReason } from '@vilnacrm/crm-platform/types/security-events';

export interface SocialFailureSignal {
  readonly kind: AuthFailureReason;
  readonly status?: number | undefined;
}
