import ChunkRetryLoader from '@/lib/reliability/chunk-retry-loader';
import type { ProtectedSession, SessionRejection } from '@/routes/types/protected-outlet-context';
import type SessionTokenProvider from '@auth/data-providers/session-token-provider';
import type { SessionRefreshKind } from '@auth/types/session/session-refresh';

import useAuthStore from './use-auth-store';

class SessionRenewalLoader implements ProtectedSession {
  public token(): string | null {
    return useAuthStore.getState().token;
  }

  public async rejected(token: string | null): Promise<SessionRejection> {
    try {
      return await (await this.provider()).rejected(token);
    } catch {
      return 'transient';
    }
  }

  public async refresh(): Promise<SessionRefreshKind> {
    try {
      return (await (await this.provider()).refresh()).kind;
    } catch {
      return 'transient';
    }
  }

  private async provider(): Promise<SessionTokenProvider> {
    const [{ AuthProviderLoader }, { default: tokens }] = await Promise.all([
      new ChunkRetryLoader(() => import('@auth/stores')).load(),
      new ChunkRetryLoader(() => import('@/modules/user/config/tokens')).load(),
    ]);
    return new AuthProviderLoader().resolve<SessionTokenProvider>(tokens.SessionTokenProvider);
  }
}

const sessionRenewalLoader = new SessionRenewalLoader();

export default sessionRenewalLoader;
