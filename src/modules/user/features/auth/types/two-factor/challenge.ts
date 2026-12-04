import type { TwoFactorDto } from '@/modules/user/types/user/two-factor-dto';
import type { AuthSessionTokens } from '@auth/types/session/session-tokens';

export interface TwoFactorChallengeInput extends TwoFactorDto {
  readonly pendingSessionId: string;
}

export type ChallengeFailureReason =
  'invalid_code' | 'expired_session' | 'locked' | 'rate_limited' | 'network' | 'server';

export interface ChallengeCompletedOutcome extends AuthSessionTokens {
  readonly kind: 'completed';
  readonly recoveryCodesRemaining: number | null;
}

export interface ChallengeFailedOutcome {
  readonly kind: 'failed';
  readonly reason: ChallengeFailureReason;
}

export type ChallengeResult = ChallengeCompletedOutcome | ChallengeFailedOutcome;
