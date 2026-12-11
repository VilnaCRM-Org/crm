import { ApolloLink, Observable, execute, gql } from '@apollo/client';

import ApolloLinkFactory from '@/modules/user/lib/apollo/apollo-link-factory';
import DeadlineFetchAdapter from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import correlationIdProvider, {
  CorrelationIdProvider,
} from '@vilnacrm/platform-module/observability/correlation-id-provider';
import sessionCorrelation from '@vilnacrm/platform-module/observability/session-correlation';
import type { ObservabilityService } from '@vilnacrm/platform-module/observability/types';
import RequestDeadlineFactory from '@vilnacrm/platform-module/reliability/request-deadline-factory';

const query = gql`
  query {
    field
  }
`;

const deadlineFetch = new DeadlineFetchAdapter(new RequestDeadlineFactory());

const createObservability = (): jest.Mocked<ObservabilityService> => ({
  init: jest.fn(),
  captureError: jest.fn(),
  setUser: jest.fn(),
  clearUser: jest.fn(),
  reportVital: jest.fn(),
});

const stubCorrelationIds = (id: string): CorrelationIdProvider => ({
  header: 'X-Request-Id',
  currentId: id,
  next: (): string => id,
});

const privateLink = (
  factory: ApolloLinkFactory,
  method: 'correlationLink' | 'errorLink'
): ApolloLink => (factory as unknown as Record<typeof method, () => ApolloLink>)[method]();

describe('ApolloLinkFactory', () => {
  it('builds a link chain terminating in an HTTP link', () => {
    const factory = new ApolloLinkFactory({
      observability: createObservability(),
      correlationIds: correlationIdProvider,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    const link = factory.build('http://localhost/graphql');

    expect(link).toBeInstanceOf(ApolloLink);
  });

  it('adds a generated correlation id header to each operation', (done) => {
    const factory = new ApolloLinkFactory({
      observability: createObservability(),
      correlationIds: correlationIdProvider,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    let headers: Record<string, string> = {};
    const terminating = new ApolloLink((operation) => {
      headers = operation.getContext().headers ?? {};
      return Observable.of({ data: { field: 1 } });
    });

    execute(ApolloLink.from([privateLink(factory, 'correlationLink'), terminating]), {
      query,
    }).subscribe({
      complete: () => {
        const requestId = headers['X-Request-Id'];

        expect(requestId).toEqual(expect.any(String));
        expect(requestId ?? '').not.toHaveLength(0);
        done();
      },
    });
  });

  it('captures network errors through observability', (done) => {
    const observability = createObservability();
    const factory = new ApolloLinkFactory({
      observability: observability,
      correlationIds: correlationIdProvider,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    const networkError = new Error('offline');
    const terminating = new ApolloLink(
      () => new Observable((observer) => observer.error(networkError))
    );

    execute(ApolloLink.from([privateLink(factory, 'errorLink'), terminating]), { query }).subscribe(
      {
        error: () => {
          expect(observability.captureError).toHaveBeenCalledWith(networkError, {
            source: 'apollo:network',
          });
          done();
        },
      }
    );
  });

  it('attaches the operation correlation id to captured errors', (done) => {
    const observability = createObservability();
    const factory = new ApolloLinkFactory({
      observability: observability,
      correlationIds: correlationIdProvider,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    const networkError = new Error('offline');
    const terminating = new ApolloLink(
      () => new Observable((observer) => observer.error(networkError))
    );

    execute(
      ApolloLink.from([
        privateLink(factory, 'correlationLink'),
        privateLink(factory, 'errorLink'),
        terminating,
      ]),
      { query }
    ).subscribe({
      error: () => {
        expect(observability.captureError).toHaveBeenCalledWith(networkError, {
          source: 'apollo:network',
          'X-Request-Id': expect.any(String),
        });
        done();
      },
    });
  });

  it('reads the request id from the injected correlation id provider', (done) => {
    const observability = createObservability();
    const correlationIds = stubCorrelationIds('trace-1');
    const factory = new ApolloLinkFactory({
      observability: observability,
      correlationIds: correlationIds,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    const networkError = new Error('offline');
    let headers: Record<string, string> = {};
    const terminating = new ApolloLink((operation) => {
      headers = operation.getContext().headers ?? {};
      return new Observable((observer) => observer.error(networkError));
    });

    execute(
      ApolloLink.from([
        privateLink(factory, 'correlationLink'),
        privateLink(factory, 'errorLink'),
        terminating,
      ]),
      { query }
    ).subscribe({
      error: () => {
        expect(headers).toEqual({
          'X-Request-Id': 'trace-1',
          [sessionCorrelation.header]: sessionCorrelation.id(),
        });
        expect(observability.captureError).toHaveBeenCalledWith(networkError, {
          source: 'apollo:network',
          'X-Request-Id': 'trace-1',
        });
        done();
      },
    });
  });

  it('captures graphql errors through observability', (done) => {
    const observability = createObservability();
    const factory = new ApolloLinkFactory({
      observability: observability,
      correlationIds: correlationIdProvider,
      sessionCorrelation: sessionCorrelation,
      deadlineFetch: deadlineFetch,
    });
    const graphQLError = { message: 'bad field' };
    const terminating = new ApolloLink(() => Observable.of({ errors: [graphQLError] }));

    execute(ApolloLink.from([privateLink(factory, 'errorLink'), terminating]), { query }).subscribe(
      {
        next: () => {
          expect(observability.captureError).toHaveBeenCalledWith(graphQLError, {
            source: 'apollo:graphql',
          });
          done();
        },
      }
    );
  });
});
