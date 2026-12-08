import type { DependencyContainer } from 'tsyringe';

import type { ApolloLinkDeps } from '@/services/types/observability/apollo-link-deps';
import type { ModuleRegistrar } from '@vilnacrm/crm-platform/di/types';
import HTTP_TOKENS from '@vilnacrm/crm-platform/https-client';
import type DeadlineFetchAdapter from '@vilnacrm/crm-platform/https-client/deadline-fetch-adapter';

import ApolloLinkFactory from './apollo-link-factory';
import correlationIdProvider from './correlation-id-provider';
import observabilityCore from './observability-core';
import ObservabilityService from './observability-service';
import sessionCorrelation from './session-correlation';
import OBSERVABILITY_TOKENS from './tokens';
import UnseenFailureReporter from './unseen-failure-reporter';

class ObservabilityRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    container.registerSingleton(OBSERVABILITY_TOKENS.ObservabilityService, ObservabilityService);
    container.register<ApolloLinkDeps>(OBSERVABILITY_TOKENS.ApolloLinkFactoryDeps, {
      useFactory: (c) => ({
        observability: c.resolve<ObservabilityService>(OBSERVABILITY_TOKENS.ObservabilityService),
        correlationIds: correlationIdProvider,
        sessionCorrelation,
        deadlineFetch: c.resolve<DeadlineFetchAdapter>(HTTP_TOKENS.DeadlineFetchAdapter),
      }),
    });
    container.registerSingleton(OBSERVABILITY_TOKENS.ApolloLinkFactory, ApolloLinkFactory);
    container.registerSingleton(OBSERVABILITY_TOKENS.UnseenFailureReporter, UnseenFailureReporter);
    this.registerRenderPathSingletons(container);
  }

  // The observability core, the correlation-id provider and the session correlation stay
  // container-free module singletons so the auth paint path can use them without loading tsyringe
  // (issue #115). Registering the existing instances as values is what lets container-resolved
  // classes inject them instead of value-importing them at the call site (issue #130).
  private registerRenderPathSingletons(container: DependencyContainer): void {
    container.register(OBSERVABILITY_TOKENS.ObservabilityCore, { useValue: observabilityCore });
    container.register(OBSERVABILITY_TOKENS.CorrelationIdProvider, {
      useValue: correlationIdProvider,
    });
    container.register(OBSERVABILITY_TOKENS.SessionCorrelation, { useValue: sessionCorrelation });
  }
}

export default new ObservabilityRegistrar();
