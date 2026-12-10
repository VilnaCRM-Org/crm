import type { RestSignOutRepository } from '@auth/repositories';
import type {
  SessionRenewalDeps,
  SessionRenewalResolver,
  SessionRenewalTokens,
} from '@auth/types/session/session-renewal-deps';
import observabilityCore from '@vilnacrm/platform-module/observability';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import type { SessionRefreshKind, SessionRenewer } from '@vilnacrm/platform-module/session/types';

import type SessionTokenProvider from './session-token-provider';

export class SessionRenewalAdapter implements SessionRenewer {
  constructor(private readonly deps: SessionRenewalDeps) {}

  public async refresh(): Promise<SessionRefreshKind> {
    try {
      const { SessionTokenProvider: token } = await this.deps.tokens();
      const provider = await (await this.deps.resolver()).resolve<SessionTokenProvider>(token);
      return (await provider.refresh()).kind;
    } catch (error) {
      observabilityCore.captureError(error, { source: 'auth:session-renewal' });
      return 'transient';
    }
  }

  public async signOut(token: string): Promise<void> {
    const { RestSignOutRepository: repositoryToken } = await this.deps.tokens();
    const resolver = await this.deps.resolver();
    await (await resolver.resolve<RestSignOutRepository>(repositoryToken)).signOut(token);
  }
}

const stores = new ChunkRetryLoader(() => import('@auth/stores'));

const tokens = new ChunkRetryLoader(() => import('@/modules/user/config/tokens'));

const sessionRenewalAdapter = new SessionRenewalAdapter({
  resolver: async (): Promise<SessionRenewalResolver> =>
    new (await stores.load()).AuthProviderLoader(),
  tokens: async (): Promise<SessionRenewalTokens> => (await tokens.load()).default,
});

export default sessionRenewalAdapter;
