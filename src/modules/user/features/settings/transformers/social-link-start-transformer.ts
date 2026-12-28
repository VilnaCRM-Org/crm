import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceErrorTransformer from '@/modules/user/transformers';

import type {
  SocialLinkChangeOutcome,
  SocialLinkFailedOutcome,
  SocialLinkFailureKind,
  SocialLinkFailureOutcome,
  SocialLinkStartOutcome,
} from '../types/social-link/outcome';
import type {
  SocialLinkHttpFailure,
  SocialLinkProblem,
  SocialLinkStartResult,
} from '../types/social-link/start-result';
import { SocialLinkProblemSchema } from '../utils/response-schemas';

const RETURN_KINDS = new Map<string | null, SocialLinkFailureKind>([
  ['cancelled', 'cancelled'],
  ['link_session_ended', 'expired'],
  ['provider_already_linked', 'provider_linked'],
  ['provider_account_already_linked', 'already_linked'],
  ['provider_unavailable', 'unavailable'],
]);

const PROBLEM_KINDS = new Map<string, SocialLinkFailureKind>([
  ['409 provider_already_linked', 'provider_linked'],
  ['403 Two-factor code required.', 'two_factor'],
  ['401 Invalid two-factor code.', 'two_factor'],
  ['403 Access Denied.', 'forbidden'],
]);

const STATUS_KINDS = new Map<number, SocialLinkFailureKind>([
  [0, 'unavailable'],
  [403, 'reauthenticate'],
  [429, 'unavailable'],
]);

/** The gateway refuses a caller without a role before user-service sees the request. */
const GATEWAY_PERMISSION_MISSING = '/problems/permission_missing';

const FIRST_SERVER_STATUS = 500;

const UNAUTHORIZED = 401;

@injectable()
export default class SocialLinkStartTransformer {
  constructor(
    @inject(AUTH_TOKENS.UserServiceErrorTransformer)
    private readonly errors: UserServiceErrorTransformer
  ) {}

  public toStart(payload: SocialLinkStartResult | undefined): SocialLinkStartOutcome {
    if (payload === undefined) return this.failed('generic');
    return { kind: 'started', authorizationUrl: payload.authorization_url };
  }

  public toReturned(result: string | null): SocialLinkChangeOutcome {
    if (result === 'linked') return { kind: 'changed' };
    return this.failed(RETURN_KINDS.get(result) ?? 'generic');
  }

  public toFailure(caught: unknown, signal: AbortSignal): SocialLinkFailureOutcome {
    if (this.errors.normalize(caught, signal).reason === 'aborted') return { kind: 'aborted' };
    const failure = Object(caught) as SocialLinkHttpFailure;
    return this.failed(failure.name === 'HttpError' ? this.kindOf(failure) : 'generic');
  }

  public endsSession(caught: unknown): boolean {
    const failure = Object(caught) as SocialLinkHttpFailure;
    if (failure.name !== 'HttpError' || failure.status !== UNAUTHORIZED) return false;
    const { detail, error_code: code } = this.problemOf(failure.cause);
    return !PROBLEM_KINDS.has(`${failure.status} ${code ?? detail}`);
  }

  private kindOf({ status, cause }: SocialLinkHttpFailure): SocialLinkFailureKind {
    if (status >= FIRST_SERVER_STATUS) return 'unavailable';
    const { type, detail, error_code: code } = this.problemOf(cause);
    if (type === GATEWAY_PERMISSION_MISSING) return 'forbidden';
    return (
      PROBLEM_KINDS.get(`${status} ${code ?? detail}`) ?? STATUS_KINDS.get(status) ?? 'generic'
    );
  }

  private problemOf(cause: unknown): SocialLinkProblem {
    const { body } = Object(cause) as { body?: unknown };
    try {
      return SocialLinkProblemSchema.parse(JSON.parse(String(body)));
    } catch {
      return {};
    }
  }

  private failed(reason: SocialLinkFailureKind): SocialLinkFailedOutcome {
    return { kind: 'failed', reason };
  }
}
