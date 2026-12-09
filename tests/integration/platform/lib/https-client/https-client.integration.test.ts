import { ReadableStream } from 'node:stream/web';

import { z } from 'zod';

import FetchHttpsClient from '@/platform/lib/https-client/fetch-https-client';
import { HttpError } from '@/platform/lib/https-client/http-error';
import HttpErrorGuard from '@/platform/lib/https-client/http-error-guard';
import HttpErrorResponseParser from '@/platform/lib/https-client/http-error-response-parser';
import HttpRequestConfigBuilder from '@/platform/lib/https-client/http-request-config-builder';
import HttpResponseProcessor from '@/platform/lib/https-client/http-response-processor';
import ResponseMessages from '@/platform/lib/https-client/response-messages';
import correlationIdProvider from '@/platform/lib/observability/correlation-id-provider';
import observabilityCore from '@/platform/lib/observability/observability-core';
import sessionCorrelation from '@/platform/lib/observability/session-correlation';
import type RequestRetryService from '@/platform/lib/resilience/request-retry-service';
import securityEventCore from '@/platform/lib/security-events/security-event-core';
import SecurityEventSignal from '@/platform/lib/security-events/security-event-signal';
import type { RetryOperation, RetryOptions } from '@/platform/types/resilience/request-retry';
import { assertInstanceOf } from '@tests/utils/assert-result';
import RequestDeadlineFactory from '@vilnacrm/crm-platform/reliability/request-deadline-factory';

jest.mock('uuid', () => ({ v4: (): string => 'test-request-id' }));

const httpErrorGuard = new HttpErrorGuard();

// Transport-focused integration: response validation is covered separately, so use a
// passthrough schema here to keep the request/transport assertions unchanged.
const passthrough = z.unknown();

const TEST_URL = 'http://localhost:8080/api/test';

const mockFetch = jest.fn() as jest.MockedFunction<typeof fetch>;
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

describe('HttpRequestConfigBuilder header and body-init resolution', () => {
  const builder = new HttpRequestConfigBuilder(correlationIdProvider, sessionCorrelation);

  it('keeps a caller-supplied Accept header instead of defaulting to JSON', () => {
    const config = builder.create('GET', undefined, {
      items: [{ name: 'Accept', value: 'text/csv' }],
    });

    expect(config.headers).toMatchObject({ Accept: 'text/csv' });
  });

  it('joins repeated caller headers of the same name in order', () => {
    const config = builder.create('GET', undefined, {
      items: [
        { name: 'Accept', value: 'application/json' },
        { name: 'Accept', value: 'text/csv' },
      ],
    });

    expect(config.headers).toMatchObject({ Accept: 'application/json, text/csv' });
  });

  it('skips body-init constructors the runtime does not expose', () => {
    const globalObject = globalThis as Record<string, unknown>;
    const originalStream = globalObject.ReadableStream;
    delete globalObject.ReadableStream;

    try {
      const config = builder.create('POST', { id: 1 }, undefined);

      expect(config.headers).toMatchObject({ 'Content-Type': 'application/json' });
      expect(config.body).toBe(JSON.stringify({ id: 1 }));
    } finally {
      globalObject.ReadableStream = originalStream;
    }
  });
});

describe('FetchHttpsClient Integration', () => {
  let client: FetchHttpsClient;
  const originalFetch = global.fetch;

  beforeAll(() => {
    global.fetch = mockFetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    // uuid is mocked to a constant, so without a distinct session id the two correlation headers
    // would assert the same literal and a regression that sourced X-Correlation-Id from the
    // per-request provider could not fail these tests.
    jest.spyOn(sessionCorrelation, 'id').mockReturnValue('test-session-id');
    client = createClient();
    mockFetch.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('GET requests', () => {
    it('should successfully make a GET request', async () => {
      const mockData = { id: 1, name: 'Test' };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(mockData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.get(TEST_URL, { schema: passthrough });

      expect(result).toEqual(mockData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });

    it('should handle GET request with AbortSignal', async () => {
      const mockData = { id: 1 };
      const controller = new AbortController();

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(mockData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.get(TEST_URL, { schema: passthrough, signal: controller.signal });

      expect(result).toEqual(mockData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });

    it('should rethrow AbortError from fetch', async () => {
      const abortError = new Error('aborted');
      abortError.name = 'AbortError';
      mockFetch.mockRejectedValueOnce(abortError);

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toBe(abortError);
    });

    it('should return undefined when JSON response body is empty or unreadable', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        clone: () => ({
          text: async (): Promise<never> => {
            throw new Error('cannot read body');
          },
        }),
      } as unknown as Response);

      const result = await client.get(TEST_URL, { schema: passthrough });
      expect(result).toBeUndefined();
    });
  });

  describe('POST requests', () => {
    it('should successfully make a POST request', async () => {
      const requestData = { name: 'New Item' };
      const responseData = { id: 1, ...requestData };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(responseData), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.post(TEST_URL, requestData, { schema: passthrough });

      expect(result).toEqual(responseData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: JSON.stringify(requestData),
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('PUT requests', () => {
    it('should successfully make a PUT request', async () => {
      const requestData = { id: 1, name: 'Updated Item' };
      const responseData = { ...requestData, updated: true };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.put(TEST_URL, requestData, { schema: passthrough });

      expect(result).toEqual(responseData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'PUT',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: JSON.stringify(requestData),
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('PATCH requests', () => {
    it('should successfully make a PATCH request', async () => {
      const requestData = { name: 'Patched Item' };
      const responseData = { id: 1, ...requestData };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.patch(TEST_URL, requestData, { schema: passthrough });

      expect(result).toEqual(responseData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: JSON.stringify(requestData),
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('DELETE requests', () => {
    it('should successfully make a DELETE request with data', async () => {
      const requestData = { id: 1 };
      const responseData = { deleted: true };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.delete(TEST_URL, requestData, { schema: passthrough });

      expect(result).toEqual(responseData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: JSON.stringify(requestData),
        signal: expect.any(AbortSignal),
      });
    });

    it('should successfully make a DELETE request without data', async () => {
      const responseData = { deleted: true };

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify(responseData), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.delete(TEST_URL, undefined, { schema: passthrough });

      expect(result).toEqual(responseData);
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('status code handling', () => {
    it('should return undefined for 204 No Content', async () => {
      mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

      const result = await client.get(TEST_URL, { schema: passthrough });

      expect(result).toBeUndefined();
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });

    it('should return undefined for 205 Reset Content', async () => {
      mockFetch.mockResolvedValueOnce(new Response(null, { status: 205 }));

      const result = await client.get(TEST_URL, { schema: passthrough });

      expect(result).toBeUndefined();
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });

    it('should return undefined for 304 Not Modified', async () => {
      mockFetch.mockResolvedValueOnce(new Response(null, { status: 304 }));

      const result = await client.get(TEST_URL, { schema: passthrough });

      expect(result).toBeUndefined();
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('request configuration', () => {
    it('should treat ReadableStream body as non-JSON without adding Content-Type', async () => {
      const globalWithStream = globalThis as unknown as { ReadableStream?: typeof ReadableStream };
      const originalReadableStream = globalWithStream.ReadableStream;
      // Provide a ReadableStream constructor for instanceof checks without relying on DOM lib types
      globalWithStream.ReadableStream = ReadableStream;
      try {
        const stream = new ReadableStream();
        mockFetch.mockResolvedValueOnce(
          new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })
        );

        await client.post(TEST_URL, stream, { schema: passthrough });

        const config = mockFetch.mock.calls[0]?.[1] as RequestInit;
        expect(config.body).toBe(stream);
        const headers = (config.headers as Record<string, string>) || {};
        expect(headers['Content-Type']).toBeUndefined();
        expect(headers.Accept).toBe('application/json');
      } finally {
        (
          global as unknown as { ReadableStream: typeof ReadableStream | undefined }
        ).ReadableStream = originalReadableStream;
      }
    });
  });

  describe('correlation header', () => {
    it('keeps caller headers but forces the generated X-Request-Id to win', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await client.get(TEST_URL, {
        schema: passthrough,
        headers: {
          items: [
            { name: 'X-Custom', value: 'keep' },
            { name: 'x-request-id', value: 'caller-drops' },
          ],
        },
      });

      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'GET',
        headers: {
          'X-Custom': 'keep',
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('error handling', () => {
    it('rejects with an AbortError and sends nothing for a signal already aborted', async () => {
      const controller = new AbortController();
      controller.abort();

      const caught = await client
        .get(TEST_URL, { schema: passthrough, signal: controller.signal })
        .catch((error: unknown) => error);

      assertInstanceOf(caught, Error);
      expect(caught.name).toBe('AbortError');
      expect(caught.message).toBe('The operation was aborted');
      expect(caught).not.toBeInstanceOf(HttpError);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it.each([401, 403])(
      'reports an unauthorized %i response as a security event and throws its HttpError',
      async (status) => {
        const report = jest.spyOn(observabilityCore, 'report').mockImplementation();
        mockFetch.mockResolvedValueOnce(
          new Response(JSON.stringify({ message: 'Denied' }), {
            status,
            headers: { 'Content-Type': 'application/json' },
          })
        );

        await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toMatchObject({
          status,
          message: 'Denied',
        });
        expect(report).toHaveBeenCalledTimes(1);
        const [signal, payload] = report.mock.calls[0] ?? [];
        expect(signal).toBeInstanceOf(SecurityEventSignal);
        expect(signal).toHaveProperty('event', 'unauthorized_response');
        expect(payload).toEqual({
          event: 'unauthorized_response',
          category: 'transport',
          reason: `http_${status}`,
          severity: 'warning',
        });
      }
    );

    it('reports no security event for a 400 response', async () => {
      const report = jest.spyOn(observabilityCore, 'report').mockImplementation();
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Bad Request' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toMatchObject({
        status: 400,
      });
      expect(report).not.toHaveBeenCalled();
    });

    it('throws the invalid-shape HttpError when a 200 body fails the schema', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 1 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const caught = await client
        .get(TEST_URL, { schema: z.object({ id: z.string() }) })
        .catch((error: unknown) => error);

      assertInstanceOf(caught, HttpError);
      expect(caught.status).toBe(200);
      expect(caught.message).toBe(ResponseMessages.INVALID_RESPONSE_SHAPE);
      expect(caught.cause).toBeInstanceOf(z.ZodError);
    });

    it('should throw HttpError on 400 Bad Request', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Bad Request' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(HttpError);
    });

    it('should throw HttpError on 500 Internal Server Error', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Internal Server Error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(HttpError);
    });

    it('should throw HttpError with message from response', async () => {
      const errorMessage = 'Custom error message';

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: errorMessage }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(errorMessage);
    });

    it('should handle plain text error responses', async () => {
      const errorText = 'Plain text error';

      mockFetch.mockResolvedValueOnce(
        new Response(errorText, {
          status: 400,
          headers: { 'Content-Type': 'text/plain' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(errorText);
    });

    it('should handle empty response body with error status', async () => {
      mockFetch.mockResolvedValueOnce(new Response('', { status: 404 }));

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(HttpError);
    });

    it('should throw HttpError on network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Failed to fetch'));

      const error = await client.get(TEST_URL, { schema: passthrough }).catch((err) => err);

      expect(httpErrorGuard.is(error)).toBe(true);
      assertInstanceOf(error, HttpError);
      expect(error.status).toBe(0);
      expect(error.message).toBe(ResponseMessages.NETWORK_ERROR);
    });

    it('should throw HttpError on non-JSON response when JSON expected', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response('invalid json content', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(
        ResponseMessages.JSON_PARSE_FAILED
      );
    });

    it('should handle empty JSON response', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response('', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.get(TEST_URL, { schema: passthrough });
      expect(result).toBeUndefined();
    });

    it('should throw HttpError for non-JSON response with 200 status', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response('<html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        })
      );

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(
        ResponseMessages.RESPONSE_NOT_JSON
      );
    });

    it('should handle errors during body extraction for error responses', async () => {
      const mockResponse = {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        url: TEST_URL,
        headers: {
          get: (key: string) => {
            if (key === 'content-type') return 'application/json';
            return null;
          },
        },
        clone: () => ({
          json: (): Promise<never> => Promise.reject(new Error('JSON parse error')),
          text: (): Promise<never> => Promise.reject(new Error('Text parse error')),
        }),
      } as unknown as Response;

      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(HttpError);
    });

    it('should use default error message when body extraction fails', async () => {
      const mockResponse = {
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        url: TEST_URL,
        headers: {
          get: (key: string) => (key === 'content-type' ? 'application/json' : null),
        },
        clone: () => ({
          json: (): Promise<never> => Promise.reject(new Error('Cannot parse')),
          text: (): Promise<never> => Promise.reject(new Error('Cannot read')),
        }),
      } as unknown as Response;

      mockFetch.mockResolvedValueOnce(mockResponse);

      const request = client.get(TEST_URL, { schema: passthrough });

      await expect(request).rejects.toMatchObject({ status: 500 });
      await expect(request).rejects.toThrow(/500/);
    });
  });

  describe('request body types', () => {
    it('should handle FormData body', async () => {
      const formData = new FormData();
      formData.append('key', 'value');

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.post(TEST_URL, formData, { schema: passthrough });

      expect(result).toEqual({ success: true });
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: formData,
        signal: expect.any(AbortSignal),
      });
    });

    it('should handle string body', async () => {
      const stringData = 'plain string';

      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

      const result = await client.post(TEST_URL, stringData, { schema: passthrough });

      expect(result).toEqual({ success: true });
      expect(mockFetch).toHaveBeenCalledWith(TEST_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': 'test-request-id',
          'X-Correlation-Id': 'test-session-id',
        },
        body: stringData,
        signal: expect.any(AbortSignal),
      });
    });
  });

  describe('edge cases for complete coverage', () => {
    it('should handle response without content-type header', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {
          get: (): null => null, // No content-type header
        },
        clone: () => ({
          text: (): Promise<string> => Promise.resolve('plain text'),
        }),
        text: (): Promise<string> => Promise.resolve('plain text'),
      } as unknown as Response;

      mockFetch.mockResolvedValueOnce(mockResponse);

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toThrow(
        ResponseMessages.RESPONSE_NOT_JSON
      );
    });

    it('should return undefined for non-JSON response with empty body', async () => {
      const mockResponse = {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: {
          get: (): string => 'text/plain',
        },
        clone: () => ({
          text: (): Promise<string> => Promise.resolve(''),
        }),
        text: (): Promise<string> => Promise.resolve(''),
      } as unknown as Response;

      mockFetch.mockResolvedValueOnce(mockResponse);

      const result = await client.get(TEST_URL, { schema: passthrough });
      expect(result).toBeUndefined();
    });
  });
});

describe('HttpError class', () => {
  it('should create HttpError with all properties', () => {
    const params = {
      status: 404,
      message: 'Not Found',
      cause: new Error('Original error'),
    };

    const error = new HttpError(params);

    expect(error.status).toBe(404);
    expect(error.message).toBe('Not Found');
    expect(error.cause).toBe(params.cause);
    expect(error.name).toBe('HttpError');
  });

  it('should create HttpError without cause', () => {
    const params = {
      status: 500,
      message: 'Server Error',
    };

    const error = new HttpError(params);

    expect(error.status).toBe(500);
    expect(error.message).toBe('Server Error');
    expect(error.cause).toBeUndefined();
  });

  it('should serialize to JSON correctly', () => {
    const params = {
      status: 403,
      message: 'Forbidden',
      cause: { detail: 'Access denied' },
    };

    const error = new HttpError(params);
    const json = error.toJSON();

    expect(json).toEqual({
      name: 'HttpError',
      message: 'Forbidden',
      status: 403,
      cause: { detail: 'Access denied' },
    });
  });

  it('should serialize to JSON without cause', () => {
    const params = {
      status: 401,
      message: 'Unauthorized',
    };

    const error = new HttpError(params);
    const json = error.toJSON();

    expect(json).toEqual({
      name: 'HttpError',
      message: 'Unauthorized',
      status: 401,
    });
  });

  it('should be instanceof HttpError', () => {
    const error = new HttpError({ status: 400, message: 'Bad Request' });

    expect(error instanceof HttpError).toBe(true);
    expect(error instanceof Error).toBe(true);
  });

  describe('isHttpError type guard', () => {
    it('should return true for HttpError instance', () => {
      const error = new HttpError({ status: 500, message: 'Error' });
      expect(httpErrorGuard.is(error)).toBe(true);
    });

    it('should return true for object with HttpError shape', () => {
      const error = {
        name: 'HttpError',
        status: 404,
        message: 'Not Found',
      };
      expect(httpErrorGuard.is(error)).toBe(true);
    });

    it('should return false for regular Error', () => {
      const error = new Error('Regular error');
      expect(httpErrorGuard.is(error)).toBe(false);
    });

    it('should return false for null', () => {
      expect(httpErrorGuard.is(null)).toBe(false);
    });

    it('should return false for undefined', () => {
      expect(httpErrorGuard.is(undefined)).toBe(false);
    });

    it('should return false for string', () => {
      expect(httpErrorGuard.is('error')).toBe(false);
    });

    it('should return false for object without status', () => {
      const error = {
        name: 'HttpError',
        message: 'Error',
      };
      expect(httpErrorGuard.is(error)).toBe(false);
    });

    it('should return false for object with wrong name', () => {
      const error = {
        name: 'SomeOtherError',
        status: 500,
        message: 'Error',
      };
      expect(httpErrorGuard.is(error)).toBe(false);
    });
  });
});
