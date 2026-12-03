import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';

import type {
  AvatarChangeOutcome,
  AvatarChangeRequest,
  AvatarFailedOutcome,
  AvatarUploadRequest,
} from '../types/avatar';
import type { AvatarProviderDeps } from '../types/avatar/provider-deps';

@injectable()
export default class AvatarProvider {
  constructor(@inject(AUTH_TOKENS.AvatarProviderDeps) private readonly deps: AvatarProviderDeps) {}

  public change(request: AvatarChangeRequest, signal: AbortSignal): Promise<AvatarChangeOutcome> {
    return request.kind === 'upload'
      ? this.upload(request, signal)
      : this.remove(request.userId, signal);
  }

  public async upload(
    request: AvatarUploadRequest,
    signal: AbortSignal
  ): Promise<AvatarChangeOutcome> {
    const { rest, transformer, session } = this.deps;
    const token = session.currentToken();
    try {
      return transformer.toUploaded(await rest.upload(request, signal));
    } catch (caught) {
      const outcome = this.reported(transformer.toUploadFailure(caught), caught, 'upload');
      if (outcome.reason === 'session_ended') session.endSessionFor(token);
      return outcome;
    }
  }

  public async remove(userId: string, signal: AbortSignal): Promise<AvatarChangeOutcome> {
    const { profile, transformer } = this.deps;
    try {
      return transformer.toRemoved(await profile.removeAvatar(userId, signal));
    } catch (caught) {
      return this.reported(transformer.toRemoveFailure(caught, signal), caught, 'remove');
    }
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
