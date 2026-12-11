import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { RestSocialSignInRepository } from '@auth/repositories';
import type SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import type { SocialCallbackQuery } from '@auth/types/social-sign-in/social-callback-view';
import type { SocialProvider } from '@auth/types/social-sign-in/social-provider';
import type { SocialSignInDeps } from '@auth/types/social-sign-in/social-sign-in-deps';
import type {
  SocialCallbackParams,
  SocialFailureOutcome,
  SocialSignInOutcome,
  SocialStartOutcome,
} from '@auth/types/social-sign-in/social-sign-in-outcome';
import type {
  SocialCompletion,
  SocialDirectCompletion,
} from '@auth/types/social-sign-in/social-sign-in-result';

@injectable()
export default class SocialSignInProvider {
  constructor(
    @inject(AUTH_TOKENS.SocialSignInRepository)
    private readonly repository: RestSocialSignInRepository,
    @inject(AUTH_TOKENS.SocialSignInTransformer)
    private readonly transformer: SocialSignInTransformer,
    @inject(AUTH_TOKENS.SocialSignInDeps) private readonly deps: SocialSignInDeps
  ) {}

  public start(provider: SocialProvider): SocialStartOutcome {
    return this.transformer.toStart(this.repository.startUrl(provider));
  }

  public forwardLink(provider: SocialProvider, query: SocialCallbackQuery): SocialStartOutcome {
    return this.transformer.toStart(this.repository.callbackUrl(provider, query));
  }

  public async complete(
    provider: SocialProvider,
    params: SocialCallbackParams,
    signal: AbortSignal
  ): Promise<SocialSignInOutcome> {
    const superseded = new AbortController();
    const stopWatching = this.onSessionChange(() => superseded.abort());
    try {
      const payload = await this.repository.complete(provider, params, signal);
      const completion = this.transformer.toCompletion(payload);
      const dropped = signal.aborted || superseded.signal.aborted;
      return dropped ? { kind: 'aborted' } : this.settle(completion);
    } catch (caught) {
      return this.failed(caught, signal);
    } finally {
      stopWatching();
    }
  }

  private failed(caught: unknown, signal: AbortSignal): SocialFailureOutcome {
    const outcome = this.transformer.fromFailure(caught, signal);
    if (outcome.kind === 'failed') {
      this.deps.securitySignals.loginFailed(this.transformer.signalOf(caught));
    }
    return outcome;
  }

  private settle(completion: SocialCompletion): SocialSignInOutcome {
    this.endEarlierSession();
    if (completion.twoFactorEnabled) {
      const { signedOut } = this.deps;
      this.deps.authState.setState({ ...signedOut, pendingSessionId: completion.pendingSessionId });
    } else {
      this.signIn(completion);
    }
    return this.transformer.toOutcome(completion);
  }

  private signIn(completion: SocialDirectCompletion): void {
    this.deps.authState.setState(this.deps.signedOut);
    this.deps.twoFactorStatus.record('disabled');
    this.deps.sessionStore.establish({
      token: completion.accessToken,
      refreshToken: completion.refreshToken,
    });
    this.deps.securitySignals.signedIn();
  }

  private onSessionChange(notify: VoidFunction): VoidFunction {
    const stopSession = this.onTokenChange(notify);
    const stopPending = this.deps.authState.subscribe((now, before) => {
      if (now.pendingSessionId !== before.pendingSessionId) notify();
    });
    return (): void => {
      stopSession();
      stopPending();
    };
  }

  private onTokenChange(notify: VoidFunction): VoidFunction {
    const { sessionStore } = this.deps;
    const token = sessionStore.token();
    return sessionStore.subscribe(() => {
      if (sessionStore.token() !== token) notify();
    });
  }

  private endEarlierSession(): void {
    if (this.deps.session.token() !== null) this.deps.session.signOut();
  }
}
