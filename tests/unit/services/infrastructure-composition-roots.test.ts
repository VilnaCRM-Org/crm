import 'reflect-metadata';
import { ApolloLink, Observable, execute, gql } from '@apollo/client';
import { container, type DependencyContainer } from 'tsyringe';

import RequestDeadlineFactory from '@/lib/reliability/request-deadline-factory';
import errorRegistrar from '@/services/error/di';
import { ErrorHandler } from '@/services/error/error-handler';
import ERROR_TOKENS from '@/services/error/tokens';
import boundaryErrorReporter from '@/services/error-reporting/boundary-error-reporter';
import errorReportingRegistrar from '@/services/error-reporting/di';
import ObservabilityErrorReporter from '@/services/error-reporting/observability-error-reporter';
import ERROR_REPORTING_TOKENS from '@/services/error-reporting/tokens';
import DeadlineFetchAdapter from '@/services/https-client/deadline-fetch-adapter';
import httpClientRegistrar from '@/services/https-client/di';
import FetchHttpsClient from '@/services/https-client/fetch-https-client';
import HttpErrorGuard from '@/services/https-client/http-error-guard';
import HttpErrorResponseParser from '@/services/https-client/http-error-response-parser';
import HttpRequestConfigBuilder from '@/services/https-client/http-request-config-builder';
import HttpResponseProcessor from '@/services/https-client/http-response-processor';
import HttpClientFactory from '@/services/https-client/https-client-factory';
import HTTP_TOKENS from '@/services/https-client/tokens';
import localeFormatterRegistrar from '@/services/locale-formatter/di';
import localeFormatterCore from '@/services/locale-formatter/locale-formatter-core';
import LocaleFormatterService from '@/services/locale-formatter/locale-formatter-service';
import LOCALE_FORMATTER_TOKENS from '@/services/locale-formatter/tokens';
import ApolloLinkFactory from '@/services/observability/apollo-link-factory';
import observabilityRegistrar from '@/services/observability/di';
import ObservabilityService from '@/services/observability/observability-service';
import OBSERVABILITY_TOKENS from '@/services/observability/tokens';
import UnseenFailureReporter from '@/services/observability/unseen-failure-reporter';
import resilienceRegistrar from '@/services/resilience/di';
import securityEventRegistrar from '@/services/security-events/di';
import { ErrorParser } from '@vilnacrm/crm-platform/errors';
import AbortErrorDetector from '@vilnacrm/crm-platform/errors/abort-error-detector';
import errorUtilsRegistrar from '@vilnacrm/crm-platform/errors/di';
import ERROR_UTILS_TOKENS from '@vilnacrm/crm-platform/errors/tokens';

function unboundContainer(tokens: readonly symbol[]): DependencyContainer {
  const child = container.createChildContainer();
  tokens.forEach((token) => expect(child.isRegistered(token)).toBe(false));

  return child;
}

const PROBE_QUERY = gql`
  query {
    field
  }
`;

describe('error utils composition root', () => {
  const tokens = [ERROR_UTILS_TOKENS.ErrorParser, ERROR_UTILS_TOKENS.AbortErrorDetector];

  it('binds the error parser and the abort detector into the container it is given', () => {
    const child = unboundContainer(tokens);

    errorUtilsRegistrar.register(child);

    expect(child.isRegistered(ERROR_UTILS_TOKENS.ErrorParser)).toBe(true);
    expect(child.isRegistered(ERROR_UTILS_TOKENS.AbortErrorDetector)).toBe(true);
  });

  it('binds each token to its own implementation as a singleton', () => {
    const child = unboundContainer(tokens);

    errorUtilsRegistrar.register(child);

    const parser = child.resolve(ERROR_UTILS_TOKENS.ErrorParser);
    const detector = child.resolve(ERROR_UTILS_TOKENS.AbortErrorDetector);
    expect(parser).toBeInstanceOf(ErrorParser);
    expect(detector).toBeInstanceOf(AbortErrorDetector);
    expect(child.resolve(ERROR_UTILS_TOKENS.ErrorParser)).toBe(parser);
  });
});

describe('error composition root', () => {
  const tokens = [ERROR_TOKENS.ErrorHandler];

  it('binds the error handler token to the ErrorHandler singleton', () => {
    const child = unboundContainer(tokens);

    errorRegistrar.register(child);
    observabilityRegistrar.register(child);

    expect(child.isRegistered(ERROR_TOKENS.ErrorHandler)).toBe(true);
    const handler = child.resolve(ERROR_TOKENS.ErrorHandler);
    expect(handler).toBeInstanceOf(ErrorHandler);
    expect(child.resolve(ERROR_TOKENS.ErrorHandler)).toBe(handler);
  });
});

describe('error reporting composition root', () => {
  const tokens = [
    ERROR_REPORTING_TOKENS.ErrorReporter,
    ERROR_REPORTING_TOKENS.BoundaryErrorReporter,
  ];

  it('binds the error reporter token to the observability-backed singleton', () => {
    const child = unboundContainer(tokens);

    errorReportingRegistrar.register(child);

    expect(child.isRegistered(ERROR_REPORTING_TOKENS.ErrorReporter)).toBe(true);
    const reporter = child.resolve(ERROR_REPORTING_TOKENS.ErrorReporter);
    expect(reporter).toBeInstanceOf(ObservabilityErrorReporter);
    expect(child.resolve(ERROR_REPORTING_TOKENS.ErrorReporter)).toBe(reporter);
  });

  it('binds the boundary reporter token to the container-free instance the shell holds', () => {
    const child = unboundContainer(tokens);

    errorReportingRegistrar.register(child);

    expect(child.isRegistered(ERROR_REPORTING_TOKENS.BoundaryErrorReporter)).toBe(true);
    expect(child.resolve(ERROR_REPORTING_TOKENS.BoundaryErrorReporter)).toBe(boundaryErrorReporter);
  });
});

describe('observability composition root', () => {
  const tokens = [
    OBSERVABILITY_TOKENS.ObservabilityService,
    OBSERVABILITY_TOKENS.ApolloLinkFactoryDeps,
    OBSERVABILITY_TOKENS.ApolloLinkFactory,
    OBSERVABILITY_TOKENS.UnseenFailureReporter,
  ];

  it('binds the observability service and the apollo link factory', () => {
    const child = unboundContainer(tokens);

    observabilityRegistrar.register(child);

    expect(child.isRegistered(OBSERVABILITY_TOKENS.ObservabilityService)).toBe(true);
    expect(child.isRegistered(OBSERVABILITY_TOKENS.ApolloLinkFactory)).toBe(true);
  });

  it('resolves one unseen-failure reporter over the observability singleton', () => {
    const child = unboundContainer(tokens);

    observabilityRegistrar.register(child);

    const service = child.resolve<ObservabilityService>(OBSERVABILITY_TOKENS.ObservabilityService);
    const reporter = child.resolve<UnseenFailureReporter>(
      OBSERVABILITY_TOKENS.UnseenFailureReporter
    );
    expect(reporter).toBeInstanceOf(UnseenFailureReporter);
    expect(child.resolve(OBSERVABILITY_TOKENS.UnseenFailureReporter)).toBe(reporter);

    const captureError = jest.spyOn(service, 'captureError').mockImplementation(() => undefined);
    const bug = new TypeError('client bug');
    try {
      reporter.report(bug, { source: 'settings:profile', stage: 'read' });

      expect(captureError).toHaveBeenCalledWith(bug, { source: 'settings:profile', stage: 'read' });
    } finally {
      captureError.mockRestore();
    }
  });

  it('resolves an apollo link factory wired to the same observability singleton', async () => {
    const child = unboundContainer(tokens);

    observabilityRegistrar.register(child);
    httpClientRegistrar.register(child);

    const service = child.resolve<ObservabilityService>(OBSERVABILITY_TOKENS.ObservabilityService);
    const linkFactory = child.resolve<ApolloLinkFactory>(OBSERVABILITY_TOKENS.ApolloLinkFactory);
    expect(service).toBeInstanceOf(ObservabilityService);
    expect(linkFactory).toBeInstanceOf(ApolloLinkFactory);
    expect(child.resolve(OBSERVABILITY_TOKENS.ObservabilityService)).toBe(service);

    // Prove the binding rather than assume it: the factory's error link reports through whichever
    // service instance it was injected with, so spying on the resolved singleton catches a factory
    // that was handed a different one.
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
      // clearMocks resets call history but not implementations, and restoreMocks is off, so a
      // failing assertion here would otherwise leave the singleton stubbed for the rest of the run.
      captureError.mockRestore();
    }
  });
});

describe('https client composition root', () => {
  const tokens = [
    HTTP_TOKENS.HttpErrorGuard,
    HTTP_TOKENS.HttpRequestConfigBuilder,
    HTTP_TOKENS.HttpErrorResponseParser,
    HTTP_TOKENS.HttpResponseProcessor,
    HTTP_TOKENS.HttpClientFactory,
    HTTP_TOKENS.RequestDeadlineFactory,
    HTTP_TOKENS.DeadlineFetchAdapter,
    HTTP_TOKENS.HttpsClientDeps,
    HTTP_TOKENS.HttpsClient,
  ];

  it('binds every http token the client graph needs', () => {
    const child = unboundContainer(tokens);

    httpClientRegistrar.register(child);

    tokens.forEach((token) => expect(child.isRegistered(token)).toBe(true));
  });

  it('binds each http token to its own implementation', () => {
    const child = unboundContainer(tokens);

    httpClientRegistrar.register(child);
    observabilityRegistrar.register(child);
    securityEventRegistrar.register(child);
    resilienceRegistrar.register(child);

    expect(child.resolve(HTTP_TOKENS.HttpErrorGuard)).toBeInstanceOf(HttpErrorGuard);
    expect(child.resolve(HTTP_TOKENS.HttpRequestConfigBuilder)).toBeInstanceOf(
      HttpRequestConfigBuilder
    );
    expect(child.resolve(HTTP_TOKENS.HttpErrorResponseParser)).toBeInstanceOf(
      HttpErrorResponseParser
    );
    expect(child.resolve(HTTP_TOKENS.HttpResponseProcessor)).toBeInstanceOf(HttpResponseProcessor);
    expect(child.resolve(HTTP_TOKENS.HttpClientFactory)).toBeInstanceOf(HttpClientFactory);
    expect(child.resolve(HTTP_TOKENS.RequestDeadlineFactory)).toBeInstanceOf(
      RequestDeadlineFactory
    );
    expect(child.resolve(HTTP_TOKENS.DeadlineFetchAdapter)).toBeInstanceOf(DeadlineFetchAdapter);
    expect(child.resolve(HTTP_TOKENS.HttpsClient)).toBeInstanceOf(FetchHttpsClient);
  });

  it('registers one deadline factory carrying the configured request timeout', () => {
    const child = unboundContainer(tokens);

    httpClientRegistrar.register(child);

    const factory = child.resolve<RequestDeadlineFactory>(HTTP_TOKENS.RequestDeadlineFactory);
    expect(factory.defaultTimeoutMs()).toBe(10_000);
    expect(child.resolve(HTTP_TOKENS.RequestDeadlineFactory)).toBe(factory);
  });
});

describe('locale formatter composition root', () => {
  const tokens = [
    LOCALE_FORMATTER_TOKENS.LocaleFormatterService,
    LOCALE_FORMATTER_TOKENS.LocaleFormatterCore,
  ];

  it('binds the formatter service and the render-path core', () => {
    const child = unboundContainer(tokens);

    localeFormatterRegistrar.register(child);

    tokens.forEach((token) => expect(child.isRegistered(token)).toBe(true));
  });

  it('binds the service as a singleton and the core as the shared module instance', () => {
    const child = unboundContainer(tokens);

    localeFormatterRegistrar.register(child);

    const service = child.resolve(LOCALE_FORMATTER_TOKENS.LocaleFormatterService);
    expect(service).toBeInstanceOf(LocaleFormatterService);
    expect(child.resolve(LOCALE_FORMATTER_TOKENS.LocaleFormatterService)).toBe(service);
    expect(child.resolve(LOCALE_FORMATTER_TOKENS.LocaleFormatterCore)).toBe(localeFormatterCore);
  });
});
