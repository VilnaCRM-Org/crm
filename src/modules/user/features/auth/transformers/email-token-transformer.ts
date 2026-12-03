import { injectable } from 'tsyringe';

import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import type {
  EmailTokenFailedOutcome,
  EmailTokenFailureReason,
  EmailTokenRedeemedOutcome,
} from '@auth/types/email-token/outcome';

const REDEEMED: EmailTokenRedeemedOutcome = { kind: 'redeemed' };

const FAILURE_REASONS = new Map<string, EmailTokenFailureReason>([
  ['email_change_token_not_found', 'invalid_link'],
  ['confirmation_token_not_found', 'invalid_link'],
  ['email_change_token_expired', 'expired_link'],
  ['rate_limited', 'rate_limited'],
]);

@injectable()
export default class EmailTokenTransformer {
  public toRedeemedOutcome(): EmailTokenRedeemedOutcome {
    return REDEEMED;
  }

  public fromFailure(failure: UserServiceFailure): EmailTokenFailedOutcome {
    return { kind: 'failed', reason: this.reasonOf(failure) };
  }

  private reasonOf(failure: UserServiceFailure): EmailTokenFailureReason {
    const { items } = failure.violations;
    if (items.some((item) => item.path === 'token')) return 'invalid_link';
    if (items.some((item) => item.reason === 'taken')) return 'email_taken';
    return FAILURE_REASONS.get(failure.reason) ?? 'transient';
  }
}
