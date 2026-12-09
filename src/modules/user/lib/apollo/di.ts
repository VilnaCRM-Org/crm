import type { DependencyContainer } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { ApolloLinkDeps } from '@/modules/user/types/lib/apollo/apollo-link-deps';
import type { ModuleRegistrar } from '@vilnacrm/crm-platform/di/types';
import HTTP_TOKENS from '@vilnacrm/crm-platform/https-client';
import type DeadlineFetchAdapter from '@vilnacrm/crm-platform/https-client/deadline-fetch-adapter';
import type * as Correlation from '@vilnacrm/crm-platform/observability/correlation-id-provider';
import type { SessionCorrelation } from '@vilnacrm/crm-platform/observability/session-correlation';
import OBSERVABILITY_TOKENS from '@vilnacrm/crm-platform/observability/tokens';
import type { ObservabilityService } from '@vilnacrm/crm-platform/observability/types';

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
      sessionCorrelation: c.resolve<SessionCorrelation>(OBSERVABILITY_TOKENS.SessionCorrelation),
      deadlineFetch: c.resolve<DeadlineFetchAdapter>(HTTP_TOKENS.DeadlineFetchAdapter),
    };
  }
}

export default new ApolloLinkRegistrar();
