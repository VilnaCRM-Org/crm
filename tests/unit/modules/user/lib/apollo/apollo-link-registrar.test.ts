import 'reflect-metadata';

import { container } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import ApolloLinkFactory from '@/modules/user/lib/apollo/apollo-link-factory';
import apolloLinkRegistrar from '@/modules/user/lib/apollo/di';
import type { ApolloLinkDeps } from '@/modules/user/types/lib/apollo/apollo-link-deps';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';

const buildChild = (): ReturnType<typeof container.createChildContainer> => {
  const child = container.createChildContainer();
  child.register(OBSERVABILITY_TOKENS.ObservabilityService, {
    useValue: { name: 'observability' },
  });
  child.register(OBSERVABILITY_TOKENS.CorrelationIdProvider, { useValue: { name: 'ids' } });
  child.register(OBSERVABILITY_TOKENS.SessionCorrelation, { useValue: { name: 'session' } });
  child.register(HTTP_TOKENS.DeadlineFetchAdapter, { useValue: { name: 'fetch' } });
  apolloLinkRegistrar.register(child);
  return child;
};

describe('ApolloLinkRegistrar (issue #419, Story 2.7)', () => {
  it('builds the link factory deps from the observability and https-client tokens', () => {
    const deps = buildChild().resolve<ApolloLinkDeps>(AUTH_TOKENS.ApolloLinkFactoryDeps);

    expect(deps).toEqual({
      observability: { name: 'observability' },
      correlationIds: { name: 'ids' },
      sessionCorrelation: { name: 'session' },
      deadlineFetch: { name: 'fetch' },
    });
  });

  it('registers one ApolloLinkFactory per container', () => {
    const child = buildChild();
    const factory = child.resolve<ApolloLinkFactory>(AUTH_TOKENS.ApolloLinkFactory);

    expect(factory).toBeInstanceOf(ApolloLinkFactory);
    expect(child.resolve(AUTH_TOKENS.ApolloLinkFactory)).toBe(factory);
  });
});
