export type UserServiceTransportFailureReason =
  'aborted' | 'network' | 'rate_limited' | 'server' | 'violation' | 'unknown';

export type UserServiceSessionFailureReason =
  | 'unauthenticated'
  | 'access_denied'
  | 'invalid_password'
  | 'locked'
  | 'expired_session'
  | 'reauth_required'
  | 'two_factor_required';

export type UserServiceTwoFactorFailureReason =
  'invalid_code' | 'setup_not_initiated' | 'already_enabled' | 'not_enabled';

export type UserServiceAccountFailureReason =
  | 'invalid_reset_token'
  | 'password_already_set'
  | 'email_change_token_not_found'
  | 'email_change_token_expired'
  | 'confirmation_token_not_found'
  | 'invalid_avatar';

export type UserServiceFailureReason =
  | UserServiceTransportFailureReason
  | UserServiceSessionFailureReason
  | UserServiceTwoFactorFailureReason
  | UserServiceAccountFailureReason;

export type FieldViolationReason = 'other' | 'taken';

export interface FieldViolation {
  readonly path: string;
  readonly reason: FieldViolationReason;
}

export interface FieldViolationSet {
  readonly items: readonly FieldViolation[];
  readonly complete: boolean;
}

export interface UserServiceFailure {
  readonly reason: UserServiceFailureReason;
  readonly status: number | null;
  readonly violations: FieldViolationSet;
}
