import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenFailureReason, EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type { RecoveryResultViewAction } from '@auth/types/password-recovery/components';

export type EmailTokenViewState = 'redeemed' | EmailTokenFailureReason;

export type EmailTokenNextStep = 'sign_in' | 'home' | 'settings' | 'retry';

export interface EmailTokenRow {
  readonly titleKey: string;
  readonly bodyKey: string;
  readonly next: EmailTokenNextStep;
  readonly back: boolean;
  readonly signedIn?: EmailTokenRow;
}

export type EmailTokenRedeem = (token: string) => Promise<EmailTokenOutcome>;

export interface EmailTokenAttemptKey {
  readonly trigger: 'load' | 'retry';
}

export interface EmailTokenAttempt {
  readonly token: string | null;
  readonly attempt: EmailTokenAttemptKey;
  readonly redeem: EmailTokenRedeem;
}

export interface EmailTokenRun {
  readonly outcome: EmailTokenOutcome | null;
  readonly retry: () => void;
}

export interface EmailTokenPendingView {
  readonly status: 'pending';
  readonly message: string;
}

export interface EmailTokenSettledView {
  readonly status: 'settled';
  readonly title: string;
  readonly body: string;
  readonly action: RecoveryResultViewAction;
  readonly back: boolean;
}

export type EmailTokenView = EmailTokenPendingView | EmailTokenSettledView;

export interface EmailTokenSectionProps {
  readonly action: EmailTokenAction;
}

export interface EmailTokenPageProps {
  readonly action: EmailTokenAction;
}

export interface CardPendingViewProps {
  readonly message: string;
}
