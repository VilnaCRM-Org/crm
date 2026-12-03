import type {
  FieldViolationSet,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';

export const STATUS_REASONS = new Map<number, UserServiceFailureReason>([
  [0, 'network'],
  [401, 'unauthenticated'],
  [422, 'violation'],
  [423, 'locked'],
  [429, 'rate_limited'],
]);

export const CODE_REASONS = new Map<string, UserServiceFailureReason>([
  ['INVALID_PASSWORD', 'invalid_password'],
  ['TWO_FACTOR_CODE_INVALID', 'invalid_code'],
  ['TWO_FACTOR_SESSION_EXPIRED', 'expired_session'],
  ['TWO_FACTOR_SETUP_NOT_INITIATED', 'setup_not_initiated'],
  ['TWO_FACTOR_ALREADY_ENABLED', 'already_enabled'],
  ['TWO_FACTOR_NOT_ENABLED', 'not_enabled'],
  ['REAUTHENTICATION_REQUIRED', 'reauth_required'],
  ['CONFIRMATION_RESEND_TOO_SOON', 'rate_limited'],
  ['PASSWORD_RESET_RATE_LIMITED', 'rate_limited'],
  ['TOO_MANY_REQUESTS', 'rate_limited'],
  ['PASSWORD_RESET_TOKEN_NOT_FOUND', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_EXPIRED', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_ALREADY_USED', 'invalid_reset_token'],
  ['PASSWORD_RESET_TOKEN_MISMATCH', 'invalid_reset_token'],
  ['PASSWORD_ALREADY_SET', 'password_already_set'],
  ['EMAIL_CHANGE_TOKEN_NOT_FOUND', 'email_change_token_not_found'],
  ['EMAIL_CHANGE_TOKEN_EXPIRED', 'email_change_token_expired'],
  ['CONFIRMATION_TOKEN_NOT_FOUND', 'confirmation_token_not_found'],
  ['INVALID_AVATAR', 'invalid_avatar'],
]);

export const FORBIDDEN_REASONS = new Map<string, UserServiceFailureReason>([
  ['FORBIDDEN Access Denied.', 'access_denied'],
  ['FORBIDDEN Two-factor code required.', 'two_factor_required'],
]);

export const VALIDATION_FAILED = 'VALIDATION_FAILED';

const TAKEN_EMAIL: FieldViolationSet = {
  items: [{ path: 'email', reason: 'taken' }],
  complete: true,
};

export const VIOLATION_SETS = new Map<string, FieldViolationSet>([
  ['EMAIL_ALREADY_REGISTERED', TAKEN_EMAIL],
]);
