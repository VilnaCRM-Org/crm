import type { ZodType } from 'zod';

export interface RequestHeader {
  readonly name: string;
  readonly value: string;
}

export interface RequestHeaders {
  readonly items: readonly RequestHeader[];
}

export type RequestMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

// Per-request config. The response `schema` is required so every REST body is validated
// (never cast) at the boundary; `signal`/`headers` are optional transport concerns.
// `timeoutMs` overrides the configured request deadline, and `retry` overrides the default
// retry decision (idempotent methods only) — opt a semantically idempotent POST in, or an
// idempotent method out (issue #147). `credentials` opts one request in to sending and storing
// cross-origin cookies; it is omitted, and the fetch default applies, everywhere else.
export interface RequestConfig<R> {
  schema: ZodType<R>;
  signal?: AbortSignal | undefined;
  headers?: RequestHeaders;
  timeoutMs?: number;
  retry?: boolean;
  credentials?: RequestCredentials;
}

export interface HttpsClient {
  get<R>(url: string, config: RequestConfig<R>): Promise<R | undefined>;
  post<T, R>(url: string, data: T, config: RequestConfig<R>): Promise<R | undefined>;
  patch<T, R>(url: string, data: T, config: RequestConfig<R>): Promise<R | undefined>;
  put<T, R>(url: string, data: T, config: RequestConfig<R>): Promise<R | undefined>;
  delete<T, R>(url: string, data: T, config: RequestConfig<R>): Promise<R | undefined>;
}
