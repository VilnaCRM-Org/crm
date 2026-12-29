import { inject, injectable } from 'tsyringe';

import type { RemoveAvatarUserMutation } from '@/api/generated/graphql';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';

import type {
  AvatarChangeOutcome,
  AvatarFailedOutcome,
  AvatarFailureReason,
  AvatarHttpFailure,
  AvatarUploadResult,
} from '../types/avatar';
import { RemoveAvatarResultSchema } from '../utils/response-schemas';

const UPLOAD_STATUS_REASONS = new Map<number, AvatarFailureReason>([
  [0, 'transient'],
  [401, 'session_ended'],
  [403, 'forbidden'],
  [413, 'too_large'],
  [422, 'invalid'],
  [429, 'rate_limited'],
  [503, 'unavailable'],
]);

const REMOVE_REASONS = new Map<UserServiceFailure['reason'], AvatarFailureReason>([
  ['unauthenticated', 'session_ended'],
  ['access_denied', 'forbidden'],
  ['rate_limited', 'rate_limited'],
  ['network', 'transient'],
  ['server', 'transient'],
  ['aborted', 'transient'],
]);

const FIRST_SERVER_STATUS = 500;

@injectable()
export default class AvatarTransformer {
  constructor(
    @inject(AUTH_TOKENS.UserServiceErrorTransformer)
    private readonly errors: UserServiceErrorTransformer
  ) {}

  public toUploaded(payload: AvatarUploadResult | undefined): AvatarChangeOutcome {
    return payload === undefined
      ? this.failed('rejected')
      : { kind: 'changed', avatarUrl: payload.avatarUrl };
  }

  public toRemoved(data: RemoveAvatarUserMutation | null | undefined): AvatarChangeOutcome {
    const user = RemoveAvatarResultSchema.safeParse(data).data?.removeAvatarUser?.user;
    return user ? { kind: 'changed', avatarUrl: user.avatarUrl } : this.failed('rejected');
  }

  public toUploadFailure(caught: unknown): AvatarFailedOutcome {
    const failure = Object(caught) as AvatarHttpFailure;
    if (failure.name !== 'HttpError') return this.failed('transient');
    const reason = UPLOAD_STATUS_REASONS.get(failure.status);
    if (reason !== undefined) return this.failed(reason);
    return this.failed(failure.status >= FIRST_SERVER_STATUS ? 'transient' : 'rejected');
  }

  public toRemoveFailure(caught: unknown, signal: AbortSignal): AvatarFailedOutcome {
    return this.failed(
      REMOVE_REASONS.get(this.errors.normalize(caught, signal).reason) ?? 'rejected'
    );
  }

  private failed(reason: AvatarFailureReason): AvatarFailedOutcome {
    return { kind: 'failed', reason };
  }
}
