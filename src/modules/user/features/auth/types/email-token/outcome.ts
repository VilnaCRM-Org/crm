export type EmailTokenFailureReason =
  'invalid_link' | 'expired_link' | 'email_taken' | 'rate_limited' | 'transient';

export interface EmailTokenRedeemedOutcome {
  readonly kind: 'redeemed';
}

export interface EmailTokenFailedOutcome {
  readonly kind: 'failed';
  readonly reason: EmailTokenFailureReason;
}

export type EmailTokenOutcome = EmailTokenRedeemedOutcome | EmailTokenFailedOutcome;
