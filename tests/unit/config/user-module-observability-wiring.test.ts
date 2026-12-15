import 'reflect-metadata';
import { ApolloLink, Observable, execute, gql } from '@apollo/client';
import { container, type DependencyContainer } from 'tsyringe';

import userModuleRegistrar from '@/modules/user/config/di';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import ApolloLinkFactory from '@/modules/user/lib/apollo/apollo-link-factory';
import httpClientRegistrar from '@vilnacrm/platform-module/https-client/di';
import observabilityRegistrar from '@vilnacrm/platform-module/observability/di';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';

const PROBE_QUERY = gql`
  query {
    field
  }
`;

const LINK_TOKENS = [AUTH_TOKENS.ApolloLinkFactoryDeps, AUTH_TOKENS.ApolloLinkFactory];

function unboundContainer(): DependencyContainer {
  const child = container.createChildContainer();
  [OBSERVABILITY_TOKENS.ObservabilityService, ...LINK_TOKENS].forEach((token) =>
    expect(child.isRegistered(token)).toBe(false)
  );

  return child;
}

describe('the user module over the platform observability root', () => {
  it('leaves the apollo link factory to the module registrar', () => {
    const child = unboundContainer();

    observabilityRegistrar.register(child);

    LINK_TOKENS.forEach((token) => expect(child.isRegistered(token)).toBe(false));

    userModuleRegistrar.register(child);

    LINK_TOKENS.forEach((token) => expect(child.isRegistered(token)).toBe(true));
  });

  it('resolves an apollo link factory wired to the same observability singleton', async () => {
    const child = unboundContainer();

    observabilityRegistrar.register(child);
    httpClientRegistrar.register(child);
    userModuleRegistrar.register(child);

    const service = child.resolve<ObservabilityService>(OBSERVABILITY_TOKENS.ObservabilityService);
    const linkFactory = child.resolve<ApolloLinkFactory>(AUTH_TOKENS.ApolloLinkFactory);
    expect(linkFactory).toBeInstanceOf(ApolloLinkFactory);
    expect(child.resolve(OBSERVABILITY_TOKENS.ObservabilityService)).toBe(service);

    const captureError = jest.spyOn(service, 'captureError').mockImplementation(() => undefined);
    const networkError = new Error('offline');
    const failing = new ApolloLink(
      () => new Observable((observer) => observer.error(networkError))
    );
    const errorLink = (linkFactory as unknown as { errorLink: () => ApolloLink }).errorLink();

    try {
      await new Promise<void>((resolve) => {
        execute(ApolloLink.from([errorLink, failing]), { query: PROBE_QUERY }).subscribe({
          error: () => resolve(),
          complete: () => resolve(),
        });
      });

      expect(captureError).toHaveBeenCalledWith(networkError, { source: 'apollo:network' });
    } finally {
      captureError.mockRestore();
    }
  });
});
