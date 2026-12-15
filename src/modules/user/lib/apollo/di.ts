import type { DependencyContainer } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { ApolloLinkDeps } from '@/modules/user/types/lib/apollo/apollo-link-deps';
import type { ModuleRegistrar } from '@vilnacrm/platform-module/di/types';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import type DeadlineFetch from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import type * as Correlation from '@vilnacrm/platform-module/observability/correlation-id-provider';
import type * as SessionIds from '@vilnacrm/platform-module/observability/session-correlation';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';

import ApolloLinkFactory from './apollo-link-factory';

class ApolloLinkRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    container.register<ApolloLinkDeps>(AUTH_TOKENS.ApolloLinkFactoryDeps, {
      useFactory: (c) => this.buildDeps(c),
    });
    container.registerSingleton(AUTH_TOKENS.ApolloLinkFactory, ApolloLinkFactory);
  }

  private buildDeps(c: DependencyContainer): ApolloLinkDeps {
    return {
      observability: c.resolve<ObservabilityService>(OBSERVABILITY_TOKENS.ObservabilityService),
      correlationIds: c.resolve<Correlation.CorrelationIdProvider>(
        OBSERVABILITY_TOKENS.CorrelationIdProvider
      ),
      sessionCorrelation: c.resolve<SessionIds.SessionCorrelation>(
        OBSERVABILITY_TOKENS.SessionCorrelation
      ),
      deadlineFetch: c.resolve<DeadlineFetch>(HTTP_TOKENS.DeadlineFetchAdapter),
    };
  }
}

export default new ApolloLinkRegistrar();
