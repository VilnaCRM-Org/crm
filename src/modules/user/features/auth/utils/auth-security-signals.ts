import { inject, injectable } from 'tsyringe';
import { v4 as uuidv4 } from 'uuid';

import type { AuthError } from '@auth/types/auth-error';
import type { RegisterResult } from '@auth/types/auth-repository';
import type { ChallengeResult } from '@auth/types/two-factor/challenge';
import type { SignInResult } from '@auth/types/two-factor/sign-in';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';
import SECURITY_EVENT_TOKENS from '@vilnacrm/platform-module/security-events/tokens';
import type {
  AuthFailureReason,
  SecurityEventRecorder,
} from '@vilnacrm/platform-module/security-events/types';

const TOO_MANY_REQUESTS = 429;
const LOCKED = 423;

const KNOWN_REASONS: ReadonlySet<string> = new Set<AuthFailureReason>([
  'authentication',
  'validation',
  'conflict',
  'server',
  'network',
]);

@injectable()
export default class AuthSecuritySignals {
  constructor(
    @inject(SECURITY_EVENT_TOKENS.SecurityEventReporter)
    private readonly recorder: SecurityEventRecorder,
    @inject(OBSERVABILITY_TOKENS.ObservabilityService)
    private readonly observability: ObservabilityService
  ) {}

  public loginSettled(result: SignInResult): void {
    if (result.ok) {
      if (result.value.kind === 'session') this.signedIn();
      return;
    }
    if (result.error.aborted) return;
    this.loginFailed(result.error);
  }

  // An opaque per-session id only, never user data (issue #115).
  public signedIn(): void {
    this.observability.setUser({ id: uuidv4() });
  }

  public loginFailed(error: unknown): void {
    this.recorder.authFailure('login', this.reasonOf(error));
  }

  public challengeSettled(result: ChallengeResult): void {
    if (result.kind === 'completed') {
      this.observability.setUser({ id: uuidv4() });
      return;
    }
    this.recorder.authFailure('login', result.reason);
  }

  public registerSettled(result: RegisterResult): void {
    if (result.ok || result.error.aborted) return;
    this.registerFailed(result.error);
  }

  public registerFailed(error: unknown): void {
    this.recorder.authFailure('registration', this.reasonOf(error));
  }

  private reasonOf(error: unknown): AuthFailureReason {
    const status = this.statusOf(error);
    if (status === TOO_MANY_REQUESTS) return 'rate_limited';
    if (status === LOCKED) return 'locked';
    const kind = (error as Partial<AuthError> | null | undefined)?.kind;
    return KNOWN_REASONS.has(kind as string) ? (kind as AuthFailureReason) : 'unknown';
  }

  private statusOf(error: unknown): number | undefined {
    const status = (error as { status?: unknown } | null | undefined)?.status;
    return typeof status === 'number' ? status : undefined;
  }
}
