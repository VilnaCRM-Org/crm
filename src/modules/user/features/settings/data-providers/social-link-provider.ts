import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SocialLinkProviderId } from '@/modules/user/types/social-link/social-link-callback';

import type {
  SocialLinkChangeOutcome,
  SocialLinkFailureOutcome,
  SocialLinkSettledOutcome,
  SocialLinksReadOutcome,
  SocialLinkStartOutcome,
} from '../types/social-link/outcome';
import type { SocialLinkProviderDeps } from '../types/social-link/provider-deps';

const ABORTED: SocialLinkFailureOutcome = { kind: 'aborted' };

const UNAVAILABLE: SocialLinkFailureOutcome = { kind: 'failed', reason: 'unavailable' };

@injectable()
export default class SocialLinkProvider {
  constructor(
    @inject(AUTH_TOKENS.SocialLinkProviderDeps) private readonly deps: SocialLinkProviderDeps
  ) {}

  public async linked(signal: AbortSignal): Promise<SocialLinksReadOutcome> {
    const { repository, transformer } = this.deps;
    try {
      return transformer.toLinked(await repository.list(signal));
    } catch (caught) {
      const failure = transformer.failure(caught, signal);
      if (failure.reason === 'unknown') this.report(caught, 'list');
      return transformer.toListFailure(failure);
    }
  }

  public start(id: SocialLinkProviderId, signal: AbortSignal): Promise<SocialLinkStartOutcome> {
    const { rest, starts, session } = this.deps;
    const token = session.token();
    return this.settle(
      async () => starts.toStart(await rest.start(id, signal)),
      (caught) => this.startFailure(caught, signal, token),
      'start'
    );
  }

  public returned(result: string | null): SocialLinkChangeOutcome {
    return this.deps.starts.toReturned(result);
  }

  public unlink(id: SocialLinkProviderId, signal: AbortSignal): Promise<SocialLinkChangeOutcome> {
    const { repository, transformer } = this.deps;
    return this.settle(
      async () => transformer.toUnlinked(await repository.unlink(id, signal)),
      (caught) => transformer.toUnlinkFailure(caught, transformer.failure(caught, signal)),
      'unlink'
    );
  }

  private async settle<TOutcome extends SocialLinkSettledOutcome>(
    run: () => Promise<TOutcome>,
    fail: (caught: unknown) => TOutcome | Promise<TOutcome>,
    stage: string
  ): Promise<TOutcome> {
    try {
      return await run();
    } catch (caught) {
      const outcome = await fail(caught);
      if (outcome.kind === 'failed' && outcome.reason === 'generic') this.report(caught, stage);
      return outcome;
    }
  }

  private async startFailure(
    caught: unknown,
    signal: AbortSignal,
    token: string | null
  ): Promise<SocialLinkFailureOutcome> {
    const { session, starts } = this.deps;
    if (!starts.endsSession(caught)) return starts.toFailure(caught, signal);
    return (await session.rejected(token)) === 'refused' ? ABORTED : UNAVAILABLE;
  }

  private report(caught: unknown, stage: string): void {
    this.deps.unseenFailures.report(caught, { source: 'settings:social-link', stage });
  }
}
