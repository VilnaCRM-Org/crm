import type { AuthFailureReason } from '@vilnacrm/crm-platform/security-events/types';

export interface SocialFailureSignal {
  readonly kind: AuthFailureReason;
  readonly status?: number | undefined;
}
