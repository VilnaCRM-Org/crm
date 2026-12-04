import type { AuthResult } from '@auth/types/auth-error';
import type { AuthSessionTokens } from '@auth/types/session/session-tokens';

export interface SignInSessionOutcome extends AuthSessionTokens {
  readonly kind: 'session';
  readonly email: string;
}

export interface SignInChallengeOutcome {
  readonly kind: 'challenge';
  readonly email: string;
  readonly pendingSessionId: string;
}

export type SignInOutcome = SignInSessionOutcome | SignInChallengeOutcome;

export type SignInResult = AuthResult<SignInOutcome>;
