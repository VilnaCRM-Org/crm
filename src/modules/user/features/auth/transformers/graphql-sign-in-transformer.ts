import { injectable } from 'tsyringe';

import type {
  CompleteTwoFactorUserMutation,
  RefreshTokenUserMutation,
  SignInUserMutation,
} from '@/api/generated/graphql';
import type { SignInDto } from '@/modules/user/types/user/sign-in-dto';
import type {
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import type { AuthError } from '@auth/types/auth-error';
import type {
  ChallengeFailedOutcome,
  ChallengeFailureReason,
  ChallengeResult,
} from '@auth/types/two-factor/challenge';
import type { SignInResult } from '@auth/types/two-factor/sign-in';
import {
  CompleteTwoFactorUserResultSchema,
  RefreshTokenUserResultSchema,
  SignInUserResultSchema,
} from '@auth/utils/response-schemas';
import type { SessionRefreshResult } from '@vilnacrm/platform-module/session/types';

const ABORTED_ERROR: AuthError = {
  kind: 'network',
  displayMessage: '',
  retryable: false,
  aborted: true,
};

const INVALID_CREDENTIALS: AuthError = {
  kind: 'authentication',
  displayMessage: 'sign_in.errors.invalid_credentials',
  retryable: false,
  reason: 'invalid_credentials',
};

const LOCKED: AuthError = {
  kind: 'authentication',
  displayMessage: 'sign_in.errors.locked',
  retryable: false,
  status: 423,
  reason: 'locked',
};

const RATE_LIMITED: AuthError = {
  kind: 'server',
  displayMessage: 'sign_in.errors.rate_limited',
  retryable: false,
  status: 429,
  reason: 'rate_limited',
};

const TRANSIENT_NETWORK: AuthError = {
  kind: 'network',
  displayMessage: 'sign_in.errors.transient',
  retryable: true,
  reason: 'transient',
};

const TRANSIENT_SERVER: AuthError = { ...TRANSIENT_NETWORK, kind: 'server' };

const FAILURES = new Map<UserServiceFailureReason, AuthError>([
  ['violation', INVALID_CREDENTIALS],
  ['unauthenticated', INVALID_CREDENTIALS],
  ['locked', LOCKED],
  ['rate_limited', RATE_LIMITED],
  ['network', TRANSIENT_NETWORK],
  ['aborted', ABORTED_ERROR],
]);

const CHALLENGE_FAILURES = new Map<UserServiceFailureReason, ChallengeFailureReason>([
  ['invalid_code', 'invalid_code'],
  ['violation', 'invalid_code'],
  ['expired_session', 'expired_session'],
  ['unauthenticated', 'expired_session'],
  ['locked', 'locked'],
  ['rate_limited', 'rate_limited'],
  ['network', 'network'],
  ['aborted', 'network'],
]);

const TRANSIENT_REFRESH_REASONS: ReadonlySet<UserServiceFailureReason> = new Set([
  'network',
  'server',
  'rate_limited',
  'aborted',
]);

const SERVER_CHALLENGE_FAILURE: ChallengeFailedOutcome = { kind: 'failed', reason: 'server' };

@injectable()
export default class GraphQLSignInTransformer {
  public toSignInResult(
    payload: SignInUserMutation | null | undefined,
    dto: SignInDto
  ): SignInResult {
    const data = SignInUserResultSchema.safeParse(payload).data?.signInUser?.user;
    const email = dto.email.toLowerCase();
    if (data?.twoFactorEnabled === true && data.pendingSessionId) {
      return {
        ok: true,
        value: { kind: 'challenge', email, pendingSessionId: data.pendingSessionId },
      };
    }
    if (data?.twoFactorEnabled === false && data.accessToken) {
      return {
        ok: true,
        value: {
          kind: 'session',
          email,
          token: data.accessToken,
          refreshToken: data.refreshToken || null,
        },
      };
    }
    return { ok: false, error: TRANSIENT_SERVER };
  }

  public toSignInFailure(failure: UserServiceFailure): SignInResult {
    return { ok: false, error: FAILURES.get(failure.reason) ?? TRANSIENT_SERVER };
  }

  public toChallengeResult(
    payload: CompleteTwoFactorUserMutation | null | undefined
  ): ChallengeResult {
    const data =
      CompleteTwoFactorUserResultSchema.safeParse(payload).data?.completeTwoFactorUser?.user;
    if (!data?.accessToken) return SERVER_CHALLENGE_FAILURE;
    return {
      kind: 'completed',
      token: data.accessToken,
      refreshToken: data.refreshToken || null,
      recoveryCodesRemaining: data.recoveryCodesRemaining ?? null,
    };
  }

  public toChallengeFailure(failure: UserServiceFailure): ChallengeFailedOutcome {
    const reason = CHALLENGE_FAILURES.get(failure.reason);
    return reason === undefined ? SERVER_CHALLENGE_FAILURE : { kind: 'failed', reason };
  }

  public toRefreshResult(payload: RefreshTokenUserMutation | null): SessionRefreshResult {
    const user = RefreshTokenUserResultSchema.safeParse(payload).data?.refreshTokenUser?.user;
    if (user === undefined) return { kind: 'refused' };
    return { kind: 'refreshed', token: user.accessToken, refreshToken: user.refreshToken };
  }

  public toRefreshFailure(failure: UserServiceFailure): SessionRefreshResult {
    return { kind: TRANSIENT_REFRESH_REASONS.has(failure.reason) ? 'transient' : 'refused' };
  }
}
