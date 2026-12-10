import type { AuthFailureReason } from '@vilnacrm/platform-module/security-events/types';

export interface SocialFailureSignal {
  readonly kind: AuthFailureReason;
  readonly status?: number | undefined;
}
