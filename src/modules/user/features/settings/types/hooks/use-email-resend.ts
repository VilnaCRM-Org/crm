import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';

import type { UserEntityAdoption } from './use-profile-load';

export interface EmailResend {
  readonly isSubmitting: boolean;
  readonly resend: () => void;
}

export interface ResendSettleContext {
  readonly email: string;
  readonly adoption: UserEntityAdoption;
  readonly issued: number;
  readonly raise: (drafts: NotificationDraftSet) => void;
}
