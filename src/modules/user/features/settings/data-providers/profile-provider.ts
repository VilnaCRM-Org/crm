import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { UserEntity } from '@/modules/user/types/user/user-entity';
import type { UserServiceFailure } from '@/modules/user/types/user-service/user-service-failure';
import OBSERVABILITY_TOKENS from '@vilnacrm/crm-platform/observability/tokens';
import type * as UnseenFailure from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';

import type GraphQLProfileRepository from '../repositories';
import type GraphQLProfileTransformer from '../transformers';
import type {
  ProfileChange,
  ProfileReadOutcome,
  ProfileResendOutcome,
  ProfileUpdateChange,
  ProfileUpdateOutcome,
} from '../types/user-profile';

@injectable()
export default class ProfileProvider {
  constructor(
    @inject(AUTH_TOKENS.GraphQLProfileRepository)
    private readonly repository: GraphQLProfileRepository,
    @inject(AUTH_TOKENS.GraphQLProfileTransformer)
    private readonly transformer: GraphQLProfileTransformer,
    @inject(OBSERVABILITY_TOKENS.UnseenFailureReporter)
    private readonly unseenFailures: UnseenFailure.default
  ) {}

  public async read(signal: AbortSignal): Promise<ProfileReadOutcome> {
    try {
      return this.transformer.toReadOutcome(await this.repository.read(signal));
    } catch (caught) {
      return this.transformer.failed(this.failure(caught, signal, 'read'));
    }
  }

  public async update(change: ProfileChange, signal: AbortSignal): Promise<ProfileUpdateOutcome> {
    try {
      return await this.send(change, signal);
    } catch (caught) {
      const failure = this.failure(caught, signal, 'update');
      if (failure.reason === 'network') return this.reconcile(change, signal);
      return this.transformer.invalid(failure) ?? this.transformer.failed(failure);
    }
  }

  public async resend(userId: string, signal: AbortSignal): Promise<ProfileResendOutcome> {
    try {
      return this.transformer.toResendOutcome(await this.repository.resend(userId, signal));
    } catch (caught) {
      return this.transformer.failed(this.failure(caught, signal, 'resend'));
    }
  }

  private async send(change: ProfileChange, signal: AbortSignal): Promise<ProfileUpdateOutcome> {
    const request = this.transformer.toRequest(change);
    const data =
      request.kind === 'set_password'
        ? await this.repository.setPassword(request.input, signal)
        : await this.repository.update(request.input, signal);
    return this.transformer.toSavedOutcome(data);
  }

  private async reconcile(
    change: ProfileChange,
    signal: AbortSignal
  ): Promise<ProfileUpdateOutcome> {
    const read = await this.read(signal);
    if (read.kind === 'failed' && read.reason === 'session_ended') return read;
    if (read.kind === 'ok' && this.applied(change, read.user)) return read;
    return { kind: 'failed', reason: 'unconfirmed' };
  }

  private applied(change: ProfileChange, user: UserEntity): boolean {
    if (change.kind === 'set_password') return user.hasPassword === true;
    if (change.newPassword !== undefined) return false;
    return this.nameApplied(change, user) && this.emailApplied(change, user);
  }

  private nameApplied({ fullName }: ProfileUpdateChange, user: UserEntity): boolean {
    return fullName === undefined || fullName === user.fullName;
  }

  private emailApplied({ email }: ProfileUpdateChange, user: UserEntity): boolean {
    return email === undefined || email.toLowerCase() === user.pendingEmail?.toLowerCase();
  }

  private failure(caught: unknown, signal: AbortSignal, stage: string): UserServiceFailure {
    const failure = this.transformer.failure(caught, signal);
    if (failure.reason === 'unknown') {
      this.unseenFailures.report(caught, { source: 'settings:profile', stage });
    }
    return failure;
  }
}
