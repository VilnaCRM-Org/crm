import '../../../setup';

import { z } from 'zod';

import FetchHttpsClient from '@/platform/lib/https-client/fetch-https-client';
import { HttpError } from '@/platform/lib/https-client/http-error';
import HttpErrorResponseParser from '@/platform/lib/https-client/http-error-response-parser';
import HttpRequestConfigBuilder from '@/platform/lib/https-client/http-request-config-builder';
import HttpResponseProcessor from '@/platform/lib/https-client/http-response-processor';
import correlationIdProvider from '@/platform/lib/observability/correlation-id-provider';
import sessionCorrelation from '@/platform/lib/observability/session-correlation';
import type RequestRetryService from '@/platform/lib/resilience/request-retry-service';
import securityEventCore from '@/platform/lib/security-events/security-event-core';
import type { RetryOperation, RetryOptions } from '@/platform/types/resilience/request-retry';
import { assertInstanceOf } from '@tests/utils/assert-result';
import RequestDeadlineFactory from '@vilnacrm/crm-platform/reliability/request-deadline-factory';

// Transport and parsing run one attempt per request here; the retry chain is exercised in
// resilience/request-retry-chain.integration.test.ts.
const singleAttempt: RequestRetryService = {
  execute: <T>(operation: RetryOperation<T>, options: RetryOptions): Promise<T> =>
    operation({ attempt: 1, remainingMs: options.budgetMs }),
} as RequestRetryService;

const createClient = (): FetchHttpsClient =>
  new FetchHttpsClient({
    requestConfigBuilder: new HttpRequestConfigBuilder(correlationIdProvider, sessionCorrelation),
    responseProcessor: new HttpResponseProcessor(new HttpErrorResponseParser(securityEventCore)),
    deadlines: new RequestDeadlineFactory(),
    retries: singleAttempt,
  });

// Transport/parse-coverage tests: schema validation is covered elsewhere, so pass a
// passthrough schema and keep these focused on status/content-type/error handling.
const passthrough = z.unknown();

describe('FetchHttpsClient Response Processing Coverage', () => {
  let client: FetchHttpsClient;
  const originalFetch = global.fetch;

  beforeEach(() => {
    client = createClient();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (jest.isMockFunction(originalFetch)) {
      jest.restoreAllMocks();
    } else {
      jest.resetAllMocks?.();
    }
  });

  describe('response content type handling', () => {
    it('should handle 204 No Content responses', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 204,
        headers: new Headers(),
      } as Response);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should handle 205 Reset Content responses', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 205,
        headers: new Headers(),
      } as Response);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should handle 304 Not Modified responses', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 304,
        headers: new Headers(),
      } as Response);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should throw HttpError for non-JSON content type', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/plain' }),
        clone() {
          return this;
        },
        text: jest.fn().mockResolvedValue('Plain text response'),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(HttpError);
      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(
        'Response is not JSON'
      );
      await expect(client.get('/test', { schema: passthrough })).rejects.toBeInstanceOf(HttpError);
      const failure = await client
        .get('/test', { schema: passthrough })
        .catch((caught: unknown) => caught);

      assertInstanceOf(failure, HttpError);
      expect(failure.status).toBe(200);
    });

    it('should handle empty text response for non-JSON content type', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/xml' }),
        clone() {
          return this;
        },
        text: jest.fn().mockResolvedValue(''),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should handle JSON parse failure with empty body', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue(''),
            json: jest.fn().mockRejectedValue(new Error('Parse error')),
          };
        },
        json: jest.fn().mockRejectedValue(new Error('Parse error')),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should throw HttpError for JSON parse failure with non-empty body', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('invalid json {'),
            json: jest.fn().mockRejectedValue(new Error('Parse error')),
          };
        },
        json: jest.fn().mockRejectedValue(new Error('Parse error')),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(HttpError);
      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(
        'Failed to parse JSON response'
      );
    });

    it('should handle whitespace-only JSON body', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('   '),
            json: jest.fn().mockRejectedValue(new Error('Parse error')),
          };
        },
        json: jest.fn().mockRejectedValue(new Error('Parse error')),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.get('/test', { schema: passthrough });

      expect(result).toBeUndefined();
    });

    it('should handle text.catch error gracefully', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: jest.fn().mockRejectedValue(new Error('Text read error')),
      } as unknown as Response;
      global.fetch = jest.fn().mockResolvedValue(mockResponse);
      const result = await client.get('/test', { schema: passthrough });
      expect(result).toBeUndefined();
    });

    it('routes work through the explicitly injected processor and parser', async () => {
      const injectedProcessor = { process: jest.fn().mockResolvedValue({ ok: true }) };
      const processorOnlyClient = new FetchHttpsClient({
        requestConfigBuilder: new HttpRequestConfigBuilder(
          correlationIdProvider,
          sessionCorrelation
        ),
        responseProcessor: injectedProcessor as never,
        deadlines: new RequestDeadlineFactory(),
        retries: singleAttempt,
      });
      global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers() });

      await expect(processorOnlyClient.get('/test', { schema: passthrough })).resolves.toEqual({
        ok: true,
      });
      expect(injectedProcessor.process).toHaveBeenCalledTimes(1);

      const injectedParser = new HttpErrorResponseParser(securityEventCore);
      const assertOk = jest.spyOn(injectedParser, 'assertOk');
      const noContentResponse = {
        ok: true,
        status: 204,
        headers: new Headers(),
      } as Response;

      await expect(
        new HttpResponseProcessor(injectedParser).process(noContentResponse, passthrough)
      ).resolves.toBeUndefined();
      expect(assertOk).toHaveBeenCalledWith(noContentResponse);
    });

    it('returns a readable parsed error payload when cloning the response fails', async () => {
      const parser = new HttpErrorResponseParser(securityEventCore);
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      try {
        await expect(
          parser.parse({
            headers: { get: () => 'application/json' },
            clone: () => {
              throw new Error('clone failed');
            },
          } as unknown as Response)
        ).resolves.toEqual({ message: 'clone failed', body: undefined });

        expect(warnSpy).toHaveBeenCalledWith(
          'Failed to parse HTTP error response',
          expect.objectContaining({
            message: 'clone failed',
          })
        );
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('handles a non-Error value thrown while cloning the response', async () => {
      const parser = new HttpErrorResponseParser(securityEventCore);
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const thrown: unknown = 'string failure';

      try {
        await expect(
          parser.parse({
            headers: { get: () => 'text/plain' },
            clone: () => {
              throw thrown;
            },
          } as unknown as Response)
        ).resolves.toEqual({ message: 'string failure', body: undefined });

        expect(warnSpy).toHaveBeenCalledWith(
          'Failed to parse HTTP error response',
          expect.objectContaining({ message: 'string failure', stack: undefined })
        );
      } finally {
        warnSpy.mockRestore();
      }
    });

    it('loads HTTP helpers when reflected constructor types are unavailable', () => {
      for (const mockPath of [
        '@/platform/lib/https-client/http-request-config-builder',
        '@/platform/lib/https-client/http-response-processor',
      ]) {
        jest.isolateModules(() => {
          jest.doMock(mockPath, () => ({ __esModule: true, default: undefined }));

          expect(require('@/platform/lib/https-client/fetch-https-client')).toBeDefined();

          jest.dontMock(mockPath);
        });
      }

      jest.isolateModules(() => {
        jest.doMock('@/platform/lib/https-client/http-error-response-parser', () => ({
          __esModule: true,
          default: undefined,
        }));

        expect(require('@/platform/lib/https-client/http-response-processor')).toBeDefined();

        jest.dontMock('@/platform/lib/https-client/http-error-response-parser');
      });
    });
  });

  describe('HTTP methods', () => {
    it('should handle POST requests', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('{"success":true}'),
            json: jest.fn().mockResolvedValue({ success: true }),
          };
        },
        json: jest.fn().mockResolvedValue({ success: true }),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.post('/test', { data: 'test' }, { schema: passthrough });

      expect(result).toEqual({ success: true });
    });

    it('should handle PUT requests', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('{"updated":true}'),
            json: jest.fn().mockResolvedValue({ updated: true }),
          };
        },
        json: jest.fn().mockResolvedValue({ updated: true }),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.put('/test', { data: 'test' }, { schema: passthrough });

      expect(result).toEqual({ updated: true });
    });

    it('should handle PATCH requests', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('{"patched":true}'),
            json: jest.fn().mockResolvedValue({ patched: true }),
          };
        },
        json: jest.fn().mockResolvedValue({ patched: true }),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.patch('/test', { data: 'test' }, { schema: passthrough });

      expect(result).toEqual({ patched: true });
    });

    it('should handle DELETE requests with body', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone() {
          return {
            text: jest.fn().mockResolvedValue('{"deleted":true}'),
            json: jest.fn().mockResolvedValue({ deleted: true }),
          };
        },
        json: jest.fn().mockResolvedValue({ deleted: true }),
      } as unknown as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.delete('/test', { id: 123 }, { schema: passthrough });

      expect(result).toEqual({ deleted: true });
    });

    it('should handle DELETE requests without body', async () => {
      const mockResponse = {
        ok: true,
        status: 204,
        headers: new Headers(),
      } as Response;

      global.fetch = jest.fn().mockResolvedValue(mockResponse);

      const result = await client.delete('/test', undefined, { schema: passthrough });

      expect(result).toBeUndefined();
    });
  });

  describe('error handling', () => {
    it('should wrap HttpError when thrown', async () => {
      const httpError = new HttpError({ status: 500, message: 'Server Error' });

      global.fetch = jest.fn().mockRejectedValue(httpError);

      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(HttpError);
    });

    it('should wrap non-HttpError as network error', async () => {
      const networkError = new Error('Network failure');

      global.fetch = jest.fn().mockRejectedValue(networkError);

      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow(HttpError);
      await expect(client.get('/test', { schema: passthrough })).rejects.toThrow('Network error');
    });

    it('throws an HttpError for non-ok responses via the response parser', async () => {
      const errorPayload = { message: 'Service down' };
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        url: '/svc',
        headers: new Headers({ 'content-type': 'application/json' }),
        clone: () => ({ json: async (): Promise<unknown> => errorPayload }),
      } as unknown as Response);

      await expect(client.get('/svc', { schema: passthrough })).rejects.toMatchObject({
        status: 503,
        message: 'Service down',
        cause: { contentType: 'application/json', url: '/svc' },
      });
    });

    it('screens successful responses through the injected HttpErrorResponseParser', async () => {
      const parser = new HttpErrorResponseParser(securityEventCore);
      const assertOk = jest.spyOn(parser, 'assertOk');
      const processor = new HttpResponseProcessor(parser);
      const okResponse = {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        clone: () => ({ text: async (): Promise<string> => '{"value":42}' }),
        json: async (): Promise<unknown> => ({ value: 42 }),
      } as unknown as Response;

      await expect(processor.process(okResponse, passthrough)).resolves.toEqual({
        value: 42,
      });
      expect(assertOk).toHaveBeenCalledWith(okResponse);
    });

    it('throws through the injected response parser for error responses', async () => {
      const parser = new HttpErrorResponseParser(securityEventCore);
      const assertOk = jest.spyOn(parser, 'assertOk');
      const errorResponse = {
        ok: false,
        status: 500,
        statusText: 'Server Error',
        url: '/api/x',
        headers: new Headers({ 'content-type': 'application/json' }),
        clone: () => ({ json: async (): Promise<unknown> => ({ message: 'kaboom' }) }),
      } as unknown as Response;

      await expect(
        new HttpResponseProcessor(parser).process(errorResponse, passthrough)
      ).rejects.toMatchObject({
        status: 500,
        message: 'kaboom',
      });
      expect(assertOk).toHaveBeenCalledWith(errorResponse);
    });

    it('allows injecting a custom HttpErrorResponseParser', async () => {
      const parser = new HttpErrorResponseParser(securityEventCore);
      const processor = new HttpResponseProcessor(parser);

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 204,
        headers: new Headers(),
      } as Response);

      const response = await global.fetch('/test');
      await expect(processor.process(response, passthrough)).resolves.toBeUndefined();
    });
  });
});
