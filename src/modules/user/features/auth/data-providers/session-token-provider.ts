import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SessionRefreshResult } from '@auth/types/session/session-refresh';
import type { SessionTokenProviderDeps } from '@auth/types/session/session-token-provider-deps';

@injectable()
export default class SessionTokenProvider {
  private inFlight: Promise<SessionRefreshResult> | null = null;

  constructor(
    @inject(AUTH_TOKENS.SessionTokenProviderDeps) private readonly deps: SessionTokenProviderDeps
  ) {}

  public refresh(): Promise<SessionRefreshResult> {
    this.inFlight ??= this.rotate().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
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
    if (this.deps.authStore.getState().refreshToken === refreshToken) this.settle(result, token);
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
