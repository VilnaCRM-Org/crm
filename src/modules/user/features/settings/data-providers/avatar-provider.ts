import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SessionRejection } from '@/routes/types/protected-outlet-context';

import type {
  AvatarChangeOutcome,
  AvatarChangeRequest,
  AvatarFailedOutcome,
  AvatarUploadAttempt,
  AvatarUploadRequest,
} from '../types/avatar';
import type { AvatarProviderDeps } from '../types/avatar/provider-deps';

const RETRYABLE: AvatarFailedOutcome = { kind: 'failed', reason: 'transient' };

@injectable()
export default class AvatarProvider {
  constructor(@inject(AUTH_TOKENS.AvatarProviderDeps) private readonly deps: AvatarProviderDeps) {}

  public change(request: AvatarChangeRequest, signal: AbortSignal): Promise<AvatarChangeOutcome> {
    return request.kind === 'upload'
      ? this.upload(request, signal)
      : this.remove(request.userId, signal);
  }

  public upload(request: AvatarUploadRequest, signal: AbortSignal): Promise<AvatarChangeOutcome> {
    return this.send({ request, signal, renewed: false });
  }

  public async remove(userId: string, signal: AbortSignal): Promise<AvatarChangeOutcome> {
    const { profile, transformer } = this.deps;
    try {
      return this.answered(
        transformer.toRemoved(await profile.removeAvatar(userId, signal)),
        'remove'
      );
    } catch (caught) {
      return this.reported(transformer.toRemoveFailure(caught, signal), caught, 'remove');
    }
  }

  private answered(outcome: AvatarChangeOutcome, stage: string): AvatarChangeOutcome {
    if (outcome.kind === 'changed') return outcome;
    return this.reported(outcome, new Error(`The avatar ${stage} answer carried no photo`), stage);
  }

  private async send(attempt: AvatarUploadAttempt): Promise<AvatarChangeOutcome> {
    const { rest, transformer, session } = this.deps;
    const token = session.token();
    try {
      return this.answered(
        transformer.toUploaded(await rest.upload(attempt.request, attempt.signal)),
        'upload'
      );
    } catch (caught) {
      const outcome = this.reported(transformer.toUploadFailure(caught), caught, 'upload');
      if (outcome.reason !== 'session_ended') return outcome;
      return this.renewed(await session.rejected(token), outcome, attempt);
    }
  }

  private renewed(
    kind: SessionRejection,
    outcome: AvatarFailedOutcome,
    attempt: AvatarUploadAttempt
  ): Promise<AvatarChangeOutcome> | AvatarFailedOutcome {
    if (kind === 'refreshed' && !attempt.renewed) return this.send({ ...attempt, renewed: true });
    return kind === 'refused' ? outcome : RETRYABLE;
  }

  private reported(
    outcome: AvatarFailedOutcome,
    caught: unknown,
    stage: string
  ): AvatarFailedOutcome {
    if (outcome.reason === 'rejected') {
      this.deps.unseenFailures.report(caught, { source: 'settings:avatar', stage });
    }
    return outcome;
  }
}
