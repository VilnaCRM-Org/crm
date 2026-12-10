import { injectable } from 'tsyringe';

import type { SocialFailureSignal } from '@auth/types/social-sign-in/social-failure-signal';
import type { SocialSignInErrorKind } from '@auth/types/social-sign-in/social-sign-in-error-kind';
import type {
  SocialFailureOutcome,
  SocialSignInOutcome,
  SocialStartOutcome,
} from '@auth/types/social-sign-in/social-sign-in-outcome';
import type {
  SocialCallbackPayload,
  SocialCompletion,
  SocialHttpFailure,
  SocialProblem,
} from '@auth/types/social-sign-in/social-sign-in-result';
import { SocialProblemSchema } from '@auth/utils/response-schemas';
import type { AuthFailureReason } from '@vilnacrm/platform-module/security-events/types';

const ERROR_KINDS = new Map<string, SocialSignInErrorKind>([
  ['missing_oauth_parameters', 'missing_parameters'],
  ['provider_mismatch', 'provider_mismatch'],
  ['unsupported_provider', 'unsupported_provider'],
  ['duplicate_email', 'duplicate_email'],
  ['social_identity_unlinked', 'identity_unlinked'],
  ['invalid_state', 'expired'],
  ['state_expired', 'expired'],
  ['provider_email_unavailable', 'email_unavailable'],
  ['unverified_provider_email', 'email_unverified'],
  ['provider_unavailable', 'unavailable'],
]);

const STATUS_REASONS = new Map<number, AuthFailureReason>([
  [401, 'authentication'],
  [403, 'authentication'],
  [409, 'conflict'],
]);
const CLIENT_ERROR = 400;
const SERVER_ERROR = 500;

@injectable()
export default class SocialSignInTransformer {
  public toStart(authorizationUrl: string): SocialStartOutcome {
    return { kind: 'redirect', authorizationUrl };
  }

  public toCompletion(payload: SocialCallbackPayload | undefined): SocialCompletion {
    if (payload === undefined) throw new TypeError('The social sign-in callback answered no body.');
    if (payload['2fa_enabled']) {
      return { twoFactorEnabled: true, pendingSessionId: payload.pending_session_id };
    }
    return {
      twoFactorEnabled: false,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
    };
  }

  public toOutcome(completion: SocialCompletion): SocialSignInOutcome {
    return completion.twoFactorEnabled
      ? { kind: 'two-factor', pendingSessionId: completion.pendingSessionId }
      : { kind: 'signed-in' };
  }

  public fromFailure(error: unknown, signal: AbortSignal): SocialFailureOutcome {
    if (signal.aborted) return { kind: 'aborted' };
    return { kind: 'failed', error: this.errorKindOf(error) };
  }

  public signalOf(error: unknown): SocialFailureSignal {
    const status = this.statusOf(error);
    return { kind: this.reasonOf(status), status };
  }

  private statusOf(error: unknown): number | undefined {
    const { name, status } = Object(error) as SocialHttpFailure;
    return name === 'HttpError' && typeof status === 'number' ? status : undefined;
  }

  private reasonOf(status: number | undefined): AuthFailureReason {
    if (status === 0) return 'network';
    if (status === undefined || status < CLIENT_ERROR) return 'unknown';
    return status >= SERVER_ERROR ? 'server' : (STATUS_REASONS.get(status) ?? 'validation');
  }

  private errorKindOf(error: unknown): SocialSignInErrorKind {
    const status = this.statusOf(error);
    if (status === 0 || (status ?? 0) >= SERVER_ERROR) return 'unavailable';
    const { error_code: code } = this.problemOf(error);
    return (code === undefined ? undefined : ERROR_KINDS.get(code)) ?? 'generic';
  }

  private problemOf(error: unknown): SocialProblem {
    const { cause } = Object(error) as SocialHttpFailure;
    const { body } = Object(cause) as { body?: unknown };
    try {
      return SocialProblemSchema.parse(JSON.parse(String(body)));
    } catch {
      return {};
    }
  }
}
