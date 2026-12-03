import { inject, injectable } from 'tsyringe';

import type {
  CurrentUserQuery,
  ResendEmailToUserMutation,
  SetPasswordUserMutation,
  UpdateUserInput,
  UpdateUserMutation,
} from '@/api/generated/graphql';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';

import type {
  ProfileFailedOutcome,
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

import type ProfileFailureTransformer from './profile-failure-transformer';

const REJECTED: ProfileFailedOutcome = { kind: 'failed', reason: 'rejected' };

@injectable()
export default class GraphQLProfileTransformer {
  constructor(
    @inject(AUTH_TOKENS.ProfileFailureTransformer)
    private readonly failures: ProfileFailureTransformer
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
    return this.failures.failure(caught, signal);
  }

  public invalid(failure: UserServiceFailure): ProfileInvalidOutcome | null {
    return this.failures.invalid(failure);
  }

  public failed(failure: UserServiceFailure): ProfileFailedOutcome {
    return this.failures.failed(failure);
  }

  private toUserOutcome(node: UserNode | null | undefined): ProfileReadOutcome {
    if (!node) return REJECTED;
    const { initials, ...fields } = node;
    return { kind: 'ok', user: { ...fields, fullName: initials } };
  }
}
