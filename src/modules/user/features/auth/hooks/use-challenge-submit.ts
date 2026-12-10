import { useCallback } from 'react';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import useAbortableSubmit from '@/modules/user/hooks/use-abortable-submit';
import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import type { AbortableSubmit } from '@/modules/user/types/hooks/use-abortable-submit';
import type { TwoFactorDto } from '@/modules/user/types/user/two-factor-dto';
import type GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import type { AuthProviderLoader } from '@auth/stores';
import useAuthStore from '@auth/stores/use-auth-store';
import type { AuthStatePatch } from '@auth/types/auth-store';
import type {
  ChallengeCompletedOutcome,
  ChallengeFailedOutcome,
  ChallengeFailureReason,
  ChallengeResult,
} from '@auth/types/two-factor/challenge';
import type { ChallengeSubmitHookDeps } from '@auth/types/two-factor/challenge-view';
import type AuthSecuritySignals from '@auth/utils/auth-security-signals';
import type { ArrivalNotice } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

const LOAD_FAILURE: ChallengeFailedOutcome = { kind: 'failed', reason: 'network' };

const NO_SESSION: ChallengeFailedOutcome = { kind: 'failed', reason: 'expired_session' };

const KEPT_CODE_COUNTS: ReadonlySet<number> = new Set([0, 1, 2]);

const NOTICE_BY_REASON = new Map<ChallengeFailureReason, ArrivalNotice>([
  ['expired_session', 'two_factor_expired'],
  ['locked', 'account_locked'],
]);

function completedPatch(outcome: ChallengeCompletedOutcome): AuthStatePatch {
  const { recoveryCodesRemaining: remaining } = outcome;
  return {
    pendingSessionId: null,
    recoveryCodesRemaining:
      remaining !== null && KEPT_CODE_COUNTS.has(remaining) ? remaining : null,
  };
}

function complete(outcome: ChallengeCompletedOutcome): void {
  useAuthStore.setState(completedPatch(outcome));
  twoFactorStatusStore.record('enabled');
  sessionStore.establish({ token: outcome.token, refreshToken: outcome.refreshToken });
}

async function resolveResult(
  loader: AuthProviderLoader,
  dto: TwoFactorDto,
  signal: AbortSignal
): Promise<ChallengeResult> {
  const { pendingSessionId } = useAuthStore.getState();
  if (pendingSessionId === null) return NO_SESSION;
  const provider = await loader
    .resolve<GraphQLSignInProvider>(AUTH_TOKENS.GraphQLSignInProvider)
    .catch(() => null);
  if (provider === null) return LOAD_FAILURE;
  return provider.completeChallenge({ twoFactorCode: dto.twoFactorCode, pendingSessionId }, signal);
}

async function recordResult(loader: AuthProviderLoader, result: ChallengeResult): Promise<void> {
  await loader
    .resolve<AuthSecuritySignals>(AUTH_TOKENS.AuthSecuritySignals)
    .then((signals) => signals.challengeSettled(result))
    .catch(() => undefined);
}

function leaveFor(result: ChallengeResult, { navigate, from }: ChallengeSubmitHookDeps): void {
  const notice = result.kind === 'failed' ? NOTICE_BY_REASON.get(result.reason) : undefined;
  if (notice === undefined) return;
  navigate(USER_ROUTE_PATHS.signIn, {
    replace: true,
    state: { ...(from === undefined ? {} : { from }), focusMain: true, notice },
  });
}

async function runChallenge(
  deps: ChallengeSubmitHookDeps,
  dto: TwoFactorDto,
  signal: AbortSignal
): Promise<ChallengeResult> {
  const result = await resolveResult(deps.loader, dto, signal);
  if (signal.aborted) return result;
  if (result.kind === 'completed') complete(result);
  await recordResult(deps.loader, result);
  if (!signal.aborted) leaveFor(result, deps);
  return result;
}

export default function useChallengeSubmit(
  deps: ChallengeSubmitHookDeps
): AbortableSubmit<TwoFactorDto, ChallengeResult> {
  const { loader, navigate, from } = deps;
  const run = useCallback(
    (dto: TwoFactorDto, signal: AbortSignal): Promise<ChallengeResult> =>
      runChallenge({ loader, navigate, from }, dto, signal),
    [loader, navigate, from]
  );
  return useAbortableSubmit(run);
}
