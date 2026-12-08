import UserDisplayNameMapper from '@/modules/user/store/user-display-name-mapper';
import type { ProtectedSession } from '@/routes/types/protected-outlet-context';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import correlationIdProvider from '@vilnacrm/crm-platform/observability/correlation-id-provider';

import type { CurrentUserOverride } from '../types/current-user/current-user-override';
import type {
  CurrentUserAttempt,
  CurrentUserFailedOutcome,
  CurrentUserErrorParse,
  CurrentUserIdentity,
  CurrentUserParse,
  CurrentUserReadOutcome,
} from '../types/current-user/current-user-read';

import CurrentUserClient from './current-user-client';
import CurrentUserResponseParser from './current-user-response-parser';

const SESSION_ENDED: CurrentUserFailedOutcome = { kind: 'failed', reason: 'session_ended' };

const UNAVAILABLE: CurrentUserFailedOutcome = { kind: 'failed', reason: 'unavailable' };

class CurrentUserSource {
  private readonly client = new CurrentUserClient();

  private readonly parser = new CurrentUserResponseParser();

  private readonly displayNames = new UserDisplayNameMapper();

  public async read(
    session: ProtectedSession,
    signal: AbortSignal,
    renewed = false
  ): Promise<CurrentUserReadOutcome> {
    const token = session.token();
    if (token === null) return SESSION_ENDED;
    const attempt = { session, token, signal, renewed, requestId: correlationIdProvider.next() };
    try {
      return await this.settle(this.parser.parse(await this.client.send(attempt)), attempt);
    } catch (error) {
      return this.failed(error, attempt);
    }
  }

  public identify({ userId, fullName, avatarUrl }: CurrentUserOverride): CurrentUserIdentity {
    return { ...this.displayNames.fromFullName(fullName), id: userId, avatarUrl };
  }

  private async settle(
    parsed: CurrentUserParse,
    attempt: CurrentUserAttempt
  ): Promise<CurrentUserReadOutcome> {
    if (parsed.kind === 'ok') {
      const { id, fullName, avatarUrl } = parsed;

      return { kind: 'ok', identity: this.identify({ userId: id, fullName, avatarUrl }) };
    }
    if (attempt.signal.aborted) return UNAVAILABLE;

    return this.outcomeFor(parsed, attempt);
  }

  private outcomeFor(
    { reason, error }: CurrentUserErrorParse,
    attempt: CurrentUserAttempt
  ): Promise<CurrentUserReadOutcome> | CurrentUserReadOutcome {
    if (reason === 'unauthorized') return this.renew(error, attempt);
    this.capture(error, attempt.requestId);

    return reason === 'unavailable' ? UNAVAILABLE : SESSION_ENDED;
  }

  private async renew(
    error: unknown,
    attempt: CurrentUserAttempt
  ): Promise<CurrentUserReadOutcome> {
    const { session, token, signal, renewed, requestId } = attempt;
    const kind = await session.rejected(token);
    if (kind === 'refreshed' && !renewed) return this.read(session, signal, true);
    this.capture(error, requestId);

    return kind === 'refused' ? SESSION_ENDED : UNAVAILABLE;
  }

  private failed(error: unknown, attempt: CurrentUserAttempt): CurrentUserReadOutcome {
    if (!attempt.signal.aborted) this.capture(error, attempt.requestId);

    return UNAVAILABLE;
  }

  private capture(error: unknown, requestId: string): void {
    observabilityCore.captureError(error, {
      source: 'settings:current-user',
      [correlationIdProvider.header]: requestId,
    });
  }
}

const currentUserSource = new CurrentUserSource();

export default currentUserSource;
