import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type {
  FieldViolationSet,
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';

import type {
  ProfileFailedOutcome,
  ProfileFailureReason,
  ProfileFieldError,
  ProfileFieldErrorSet,
  ProfileInvalidOutcome,
} from '../types/user-profile/outcome';

const FAILURE_REASONS = new Map<UserServiceFailureReason, ProfileFailureReason>([
  ['unauthenticated', 'session_ended'],
  ['access_denied', 'forbidden'],
  ['rate_limited', 'rate_limited'],
  ['reauth_required', 'reauth_required'],
  ['password_already_set', 'password_already_set'],
  ['network', 'transient'],
  ['server', 'transient'],
  ['aborted', 'transient'],
]);

const VIOLATION_FIELDS = new Map<string, ProfileFieldError>([
  ['initials:other', { field: 'fullName', reason: 'name_rejected' }],
  ['email:other', { field: 'email', reason: 'email_invalid' }],
  ['email:taken', { field: 'email', reason: 'email_taken' }],
  ['newPassword:other', { field: 'newPassword', reason: 'new_password_rejected' }],
]);

const REASON_FIELDS = new Map<UserServiceFailureReason, ProfileFieldError>([
  ['invalid_password', { field: 'currentPassword', reason: 'password_wrong' }],
  ['two_factor_required', { field: 'twoFactorCode', reason: 'code_required' }],
  ['invalid_code', { field: 'twoFactorCode', reason: 'code_invalid' }],
]);

@injectable()
export default class ProfileFailureTransformer {
  constructor(
    @inject(AUTH_TOKENS.UserServiceErrorTransformer)
    private readonly errors: UserServiceErrorTransformer
  ) {}

  public failure(caught: unknown, signal: AbortSignal): UserServiceFailure {
    return this.errors.normalize(caught, signal);
  }

  public invalid(failure: UserServiceFailure): ProfileInvalidOutcome | null {
    const error = REASON_FIELDS.get(failure.reason);
    if (error !== undefined) return { kind: 'invalid', errors: { items: [error] } };
    const errors = failure.reason === 'violation' ? this.fieldErrors(failure.violations) : null;
    return errors === null ? null : { kind: 'invalid', errors };
  }

  public failed(failure: UserServiceFailure): ProfileFailedOutcome {
    return { kind: 'failed', reason: FAILURE_REASONS.get(failure.reason) ?? 'rejected' };
  }

  private fieldErrors({ items, complete }: FieldViolationSet): ProfileFieldErrorSet | null {
    if (!complete || items.length === 0) return null;
    const found: ProfileFieldError[] = [];
    for (const violation of items) {
      const error = VIOLATION_FIELDS.get(`${violation.path}:${violation.reason}`);
      if (error === undefined) return null;
      found.push(error);
    }
    return { items: found };
  }
}
