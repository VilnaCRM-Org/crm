import 'reflect-metadata';
import { container, type DependencyContainer } from 'tsyringe';

import ErrorReporterClass from '@/platform/lib/error-reporting/observability-error-reporter';
import ERROR_REPORTING_TOKENS from '@/platform/lib/error-reporting/tokens';
import FetchHttpsClient from '@/platform/lib/https-client/fetch-https-client';
import HttpErrorResponseParser from '@/platform/lib/https-client/http-error-response-parser';
import HttpRequestConfigBuilder from '@/platform/lib/https-client/http-request-config-builder';
import HttpResponseProcessor from '@/platform/lib/https-client/http-response-processor';
import HttpClientFactory from '@/platform/lib/https-client/https-client-factory';
import LocaleFormatterService from '@/platform/lib/locale-formatter/locale-formatter-service';
import LOCALE_FORMATTER_TOKENS from '@/platform/lib/locale-formatter/tokens';
import ObservabilityService from '@/platform/lib/observability/observability-service';
import ErrorParser from '@/platform/utils/error-parsing/error-parser';
import { ErrorHandler } from '@vilnacrm/platform-module/error-handling';
import errorRegistrar from '@vilnacrm/platform-module/error-handling/di';
import ERROR_TOKENS from '@vilnacrm/platform-module/error-handling/tokens';
import AbortErrorDetector from '@vilnacrm/platform-module/error-parsing/abort-error-detector';
import errorUtilsRegistrar from '@vilnacrm/platform-module/error-parsing/di';
import ERROR_UTILS_TOKENS from '@vilnacrm/platform-module/error-parsing/tokens';
import { boundaryErrorReporter } from '@vilnacrm/platform-module/error-reporting';
import errorReportingRegistrar from '@vilnacrm/platform-module/error-reporting/di';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import DeadlineFetchAdapter from '@vilnacrm/platform-module/https-client/deadline-fetch-adapter';
import httpClientRegistrar from '@vilnacrm/platform-module/https-client/di';
import HttpErrorGuard from '@vilnacrm/platform-module/https-client/http-error-guard';
import localeFormatterCore from '@vilnacrm/platform-module/locale';
import localeFormatterRegistrar from '@vilnacrm/platform-module/locale-formatter/di';
import observabilityRegistrar from '@vilnacrm/platform-module/observability/di';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import UnseenFailureReporter from '@vilnacrm/platform-module/observability/unseen-failure-reporter';
import RequestDeadlineFactory from '@vilnacrm/platform-module/reliability/request-deadline-factory';
import resilienceRegistrar from '@vilnacrm/platform-module/resilience/di';
import securityEventRegistrar from '@vilnacrm/platform-module/security-events/di';

function unboundContainer(tokens: readonly symbol[]): DependencyContainer {
  const child = container.createChildContainer();
  tokens.forEach((token) => expect(child.isRegistered(token)).toBe(false));

  return child;
}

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

    const parser = child.resolve<ErrorParser>(ERROR_UTILS_TOKENS.ErrorParser);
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
    expect(reporter).toBeInstanceOf(ErrorReporterClass);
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
    OBSERVABILITY_TOKENS.UnseenFailureReporter,
  ];

  it('binds the observability service as one singleton', () => {
    const child = unboundContainer(tokens);

    observabilityRegistrar.register(child);

    expect(child.isRegistered(OBSERVABILITY_TOKENS.ObservabilityService)).toBe(true);
    const service = child.resolve(OBSERVABILITY_TOKENS.ObservabilityService);
    expect(service).toBeInstanceOf(ObservabilityService);
    expect(child.resolve(OBSERVABILITY_TOKENS.ObservabilityService)).toBe(service);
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
