import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SessionRefreshFlight } from '@auth/types/session/session-refresh';
import type { SessionTokenProviderDeps } from '@auth/types/session/session-token-provider-deps';
import type { ProtectedSession, SessionRejection } from '@vilnacrm/platform-module/routes';
import type {
  SessionRefreshResult,
  SessionRefreshTransientOutcome,
} from '@vilnacrm/platform-module/session/types';

const SUPERSEDED: SessionRefreshTransientOutcome = { kind: 'transient' };

@injectable()
export default class SessionTokenProvider implements ProtectedSession {
  private inFlight: SessionRefreshFlight | null = null;

  constructor(
    @inject(AUTH_TOKENS.SessionTokenProviderDeps) private readonly deps: SessionTokenProviderDeps
  ) {}

  public token(): string | null {
    return this.deps.sessionStore.token();
  }

  public async rejected(token: string | null): Promise<SessionRejection> {
    const current = this.token();
    if (current === null) return 'refused';
    return token === current ? (await this.refresh()).kind : 'refreshed';
  }

  public refresh(): Promise<SessionRefreshResult> {
    const refreshToken = this.deps.sessionStore.refreshToken();
    if (this.inFlight?.refreshToken === refreshToken) return this.inFlight.request;
    const request = this.rotate().finally(() => {
      if (this.inFlight?.request === request) this.inFlight = null;
    });
    this.inFlight = { refreshToken, request };
    return request;
  }

  private async rotate(): Promise<SessionRefreshResult> {
    const token = this.token();
    const refreshToken = this.deps.sessionStore.refreshToken();
    if (refreshToken === null) {
      this.deps.sessionLink.endSessionFor(token);
      return { kind: 'refused' };
    }
    const result = await this.deps.provider.refresh(refreshToken);
    if (this.deps.sessionStore.refreshToken() !== refreshToken) return SUPERSEDED;
    this.settle(result, token);
    return result;
  }

  private settle(result: SessionRefreshResult, token: string | null): void {
    if (result.kind === 'refreshed') {
      this.deps.sessionStore.establish({ token: result.token, refreshToken: result.refreshToken });
    } else if (result.kind === 'refused') {
      this.deps.sessionLink.endSessionFor(token);
    }
  }
}
