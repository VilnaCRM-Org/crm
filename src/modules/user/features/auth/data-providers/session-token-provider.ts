import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { ProtectedSession, SessionRejection } from '@/routes/types/protected-outlet-context';
import type {
  SessionRefreshFlight,
  SessionRefreshResult,
  SessionRefreshTransientOutcome,
} from '@auth/types/session/session-refresh';
import type { SessionTokenProviderDeps } from '@auth/types/session/session-token-provider-deps';

const SUPERSEDED: SessionRefreshTransientOutcome = { kind: 'transient' };

@injectable()
export default class SessionTokenProvider implements ProtectedSession {
  private inFlight: SessionRefreshFlight | null = null;

  constructor(
    @inject(AUTH_TOKENS.SessionTokenProviderDeps) private readonly deps: SessionTokenProviderDeps
  ) {}

  public token(): string | null {
    return this.deps.authStore.getState().token;
  }

  public async rejected(token: string | null): Promise<SessionRejection> {
    const current = this.token();
    if (current === null) return 'refused';
    return token === current ? (await this.refresh()).kind : 'refreshed';
  }

  public refresh(): Promise<SessionRefreshResult> {
    const { refreshToken } = this.deps.authStore.getState();
    if (this.inFlight?.refreshToken === refreshToken) return this.inFlight.request;
    const request = this.rotate().finally(() => {
      if (this.inFlight?.request === request) this.inFlight = null;
    });
    this.inFlight = { refreshToken, request };
    return request;
  }

  public async signOut(): Promise<void> {
    const { token } = this.deps.authStore.getState();
    if (token === null) return;
    await this.deps.signOutRepository.signOut(token).catch(() => undefined);
  }

  private async rotate(): Promise<SessionRefreshResult> {
    const { token, refreshToken } = this.deps.authStore.getState();
    if (refreshToken === null) {
      this.deps.sessionLink.endSessionFor(token);
      return { kind: 'refused' };
    }
    const result = await this.deps.provider.refresh(refreshToken);
    if (this.deps.authStore.getState().refreshToken !== refreshToken) return SUPERSEDED;
    this.settle(result, token);
    return result;
  }

  private settle(result: SessionRefreshResult, token: string | null): void {
    if (result.kind === 'refreshed') {
      this.deps.authStore.setState({ token: result.token, refreshToken: result.refreshToken });
    } else if (result.kind === 'refused') {
      this.deps.sessionLink.endSessionFor(token);
    }
  }
}
