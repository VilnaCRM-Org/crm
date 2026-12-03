import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenProviderDeps } from '@auth/types/email-token/email-token-provider-deps';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';

@injectable()
export default class EmailTokenProvider {
  constructor(
    @inject(AUTH_TOKENS.EmailTokenProviderDeps) private readonly deps: EmailTokenProviderDeps
  ) {}

  public async redeem(action: EmailTokenAction, token: string): Promise<EmailTokenOutcome> {
    try {
      await this.deps.repository.redeem(action, token);
    } catch (caught) {
      return this.deps.transformer.fromFailure(this.deps.errors.normalize(caught));
    }
    if (action === 'confirm_email_change') this.endLocalSession();
    return this.deps.transformer.toRedeemedOutcome();
  }

  private endLocalSession(): void {
    if (this.deps.session.token() !== null) this.deps.session.signOut();
  }
}
