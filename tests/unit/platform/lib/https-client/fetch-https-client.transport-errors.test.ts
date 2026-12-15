import 'reflect-metadata';

import { z } from 'zod';

import FetchHttpsClient from '@/platform/lib/https-client/fetch-https-client';
import { HttpError } from '@/platform/lib/https-client/http-error';
import HttpErrorResponseParser from '@/platform/lib/https-client/http-error-response-parser';
import HttpRequestConfigBuilder from '@/platform/lib/https-client/http-request-config-builder';
import HttpResponseProcessor from '@/platform/lib/https-client/http-response-processor';
import ResponseMessages from '@/platform/lib/https-client/response-messages';
import correlationIdProvider from '@/platform/lib/observability/correlation-id-provider';
import sessionCorrelation from '@/platform/lib/observability/session-correlation';
import type RequestRetryService from '@/platform/lib/resilience/request-retry-service';
import securityEventCore from '@/platform/lib/security-events/security-event-core';
import type { RetryOperation, RetryOptions } from '@/platform/types/resilience/request-retry';
import RequestDeadlineFactory from '@vilnacrm/platform-module/reliability/request-deadline-factory';

jest.mock('uuid', () => ({ v4: (): string => 'test-request-id' }));

const passthrough = z.unknown();
const TEST_URL = '/api/test';

function createOkResponse(): Response {
  const payload = { ok: true };
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async (): Promise<unknown> => payload,
    clone: (): Response =>
      ({ text: async (): Promise<string> => JSON.stringify(payload) }) as Response,
  } as unknown as Response;
}

// Transport edges are exercised one attempt at a time; the retry policy has its own suite
// (fetch-https-client.resilience.test.ts).
const singleAttempt: RequestRetryService = {
  execute: <T>(operation: RetryOperation<T>, options: RetryOptions): Promise<T> =>
    operation({ attempt: 1, remainingMs: options.budgetMs }),
} as RequestRetryService;

describe('FetchHttpsClient transport edges', () => {
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;
  let client: FetchHttpsClient;

  beforeEach(() => {
    mockFetch = jest.fn();
    global.fetch = mockFetch as unknown as typeof fetch;
    client = new FetchHttpsClient({
      requestConfigBuilder: new HttpRequestConfigBuilder(correlationIdProvider, sessionCorrelation),
      responseProcessor: new HttpResponseProcessor(new HttpErrorResponseParser(securityEventCore)),
      deadlines: new RequestDeadlineFactory(),
      retries: singleAttempt,
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  describe('abort signal wiring', () => {
    it('always sends the request under a deadline signal, even with no caller signal', async () => {
      mockFetch.mockResolvedValue(createOkResponse());

      await client.get(TEST_URL, { schema: passthrough });

      const requestInit = mockFetch.mock.calls[0][1] as RequestInit;
      expect(Object.keys(requestInit)).toEqual(['method', 'headers', 'signal']);
      expect(requestInit.signal).toBeInstanceOf(AbortSignal);
      expect(requestInit.signal?.aborted).toBe(false);
    });

    it('forwards a caller abort through the deadline signal on the request', async () => {
      mockFetch.mockResolvedValue(createOkResponse());
      const controller = new AbortController();

      await client.get(TEST_URL, { schema: passthrough, signal: controller.signal });

      const requestInit = mockFetch.mock.calls[0][1] as RequestInit;
      expect(requestInit.signal).not.toBe(controller.signal);
      expect(requestInit.signal?.aborted).toBe(false);
      controller.abort();
      expect(requestInit.signal?.aborted).toBe(true);
    });
  });

  describe('non-object transport failures', () => {
    it('wraps a null rejection in a network HttpError', async () => {
      mockFetch.mockRejectedValue(null);

      const request = client.get(TEST_URL, { schema: passthrough });

      await expect(request).rejects.toBeInstanceOf(HttpError);
      await expect(request).rejects.toMatchObject({
        status: 0,
        message: ResponseMessages.NETWORK_ERROR,
        cause: null,
      });
    });

    it('wraps an undefined rejection in a network HttpError', async () => {
      mockFetch.mockRejectedValue(undefined);

      const request = client.get(TEST_URL, { schema: passthrough });

      await expect(request).rejects.toBeInstanceOf(HttpError);
      await expect(request).rejects.toMatchObject({
        status: 0,
        message: ResponseMessages.NETWORK_ERROR,
      });
    });

    it('wraps a bare string rejection in a network HttpError', async () => {
      mockFetch.mockRejectedValue('socket hang up');

      const request = client.get(TEST_URL, { schema: passthrough });

      await expect(request).rejects.toBeInstanceOf(HttpError);
      await expect(request).rejects.toMatchObject({
        status: 0,
        message: ResponseMessages.NETWORK_ERROR,
        cause: 'socket hang up',
      });
    });

    it('still rethrows an AbortError untouched', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      mockFetch.mockRejectedValue(abortError);

      await expect(client.get(TEST_URL, { schema: passthrough })).rejects.toBe(abortError);
    });
  });
});
