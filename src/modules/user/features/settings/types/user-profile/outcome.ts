import type { UserEntity } from '@/modules/user/types/user/user-entity';

export type ProfileField =
  'fullName' | 'email' | 'currentPassword' | 'newPassword' | 'twoFactorCode';

export type FieldErrorReason =
  | 'name_rejected'
  | 'email_taken'
  | 'email_invalid'
  | 'password_wrong'
  | 'new_password_rejected'
  | 'code_required'
  | 'code_invalid';

export interface ProfileFieldError {
  readonly field: ProfileField;
  readonly reason: FieldErrorReason;
}

export interface ProfileFieldErrorSet {
  readonly items: readonly ProfileFieldError[];
}

export type ProfileFailureReason =
  | 'session_ended'
  | 'forbidden'
  | 'rate_limited'
  | 'reauth_required'
  | 'password_already_set'
  | 'transient'
  | 'unconfirmed'
  | 'rejected';

export interface ProfileUserOutcome {
  readonly kind: 'ok';
  readonly user: UserEntity;
}

export interface ProfileInvalidOutcome {
  readonly kind: 'invalid';
  readonly errors: ProfileFieldErrorSet;
}

export interface ProfileSentOutcome {
  readonly kind: 'sent';
  readonly confirmed: boolean;
}

export interface ProfileFailedOutcome {
  readonly kind: 'failed';
  readonly reason: ProfileFailureReason;
}

export type ProfileReadOutcome = ProfileUserOutcome | ProfileFailedOutcome;

export type ProfileUpdateOutcome =
  ProfileUserOutcome | ProfileInvalidOutcome | ProfileFailedOutcome;

export type ProfileResendOutcome = ProfileSentOutcome | ProfileFailedOutcome;
