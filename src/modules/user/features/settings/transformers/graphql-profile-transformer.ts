import { inject, injectable } from 'tsyringe';

import type {
  CurrentUserQuery,
  ResendEmailToUserMutation,
  SetPasswordUserMutation,
  UpdateUserInput,
  UpdateUserMutation,
} from '@/api/generated/graphql';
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
  ProfileReadOutcome,
  ProfileResendOutcome,
  ProfileUpdateOutcome,
} from '../types/user-profile/outcome';
import type { ProfileChange } from '../types/user-profile/profile-change';
import type { ProfileRequest } from '../types/user-profile/profile-request';
import type { UserNode } from '../types/user-profile/user-node';
import {
  CurrentUserResultSchema,
  ResendEmailResultSchema,
  SetPasswordResultSchema,
  UpdateUserResultSchema,
} from '../utils/response-schemas';

const FAILURE_REASONS = new Map<UserServiceFailureReason, ProfileFailureReason>([
  ['unauthenticated', 'session_ended'],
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

const REJECTED: ProfileFailedOutcome = { kind: 'failed', reason: 'rejected' };

@injectable()
export default class GraphQLProfileTransformer {
  constructor(
    @inject(AUTH_TOKENS.UserServiceErrorTransformer)
    private readonly errors: UserServiceErrorTransformer
  ) {}

  public toRequest(change: ProfileChange): ProfileRequest {
    const code = change.twoFactorCode === undefined ? {} : { twoFactorCode: change.twoFactorCode };
    if (change.kind === 'set_password') {
      return {
        kind: 'set_password',
        input: { id: change.id, newPassword: change.newPassword, ...code },
      };
    }
    const input: UpdateUserInput = {
      id: change.id,
      ...(change.currentPassword === undefined ? {} : { password: change.currentPassword }),
      ...(change.fullName === undefined ? {} : { initials: change.fullName }),
      ...(change.email === undefined ? {} : { email: change.email }),
      ...(change.newPassword === undefined ? {} : { newPassword: change.newPassword }),
      ...code,
    };
    return { kind: 'update', input };
  }

  public toReadOutcome(data: CurrentUserQuery | null | undefined): ProfileReadOutcome {
    const parsed = CurrentUserResultSchema.safeParse(data);
    return this.toUserOutcome(parsed.success ? parsed.data?.meUser : null);
  }

  public toSavedOutcome(
    data: UpdateUserMutation | SetPasswordUserMutation | null | undefined
  ): ProfileUpdateOutcome {
    const updated = UpdateUserResultSchema.safeParse(data).data?.updateUser?.user;
    const set = SetPasswordResultSchema.safeParse(data).data?.setPasswordUser?.user;
    return this.toUserOutcome(updated ?? set);
  }

  public toResendOutcome(data: ResendEmailToUserMutation | null | undefined): ProfileResendOutcome {
    const parsed = ResendEmailResultSchema.safeParse(data);
    const user = parsed.success ? parsed.data?.resendEmailToUser?.user : null;
    return user ? { kind: 'sent', confirmed: user.confirmed } : REJECTED;
  }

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

  private toUserOutcome(node: UserNode | null | undefined): ProfileReadOutcome {
    if (!node) return REJECTED;
    const { initials, ...fields } = node;
    return { kind: 'ok', user: { ...fields, fullName: initials } };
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
