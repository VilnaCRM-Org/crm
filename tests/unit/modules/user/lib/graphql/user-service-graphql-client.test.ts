import rawEnv from '@/config/env/raw-env';
import appConfigSource from '@/config/runtime/app-config-source';
import ApiError from '@/modules/user/lib/api-errors/api-error';
import ApiErrorCodes from '@/modules/user/lib/api-errors/api-error-codes';
import UserServiceGraphQLClient from '@/modules/user/lib/graphql/user-service-graphql-client';
import sessionCorrelation from '@/services/observability/session-correlation';
import { buildToken } from '@tests/builders';

const BODY = '{"query":"{ __typename }"}';

const answer = (): jest.SpyInstance =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(
      async (): Promise<Response> => new Response('{"data":{}}', { status: 200 })
    );

const headersSent = (fetchSpy: jest.SpyInstance): Record<string, string> =>
  ((fetchSpy.mock.calls[0]?.[1] ?? {}) as RequestInit).headers as Record<string, string>;

describe('UserServiceGraphQLClient', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends the body it is given with a Bearer token when one is set', async () => {
    const fetchSpy = answer();
    const token = buildToken();
    const requestId = crypto.randomUUID();

    await expect(
      new UserServiceGraphQLClient().send({ body: BODY, token, requestId })
    ).resolves.toEqual({ status: 200, text: '{"data":{}}' });

    expect(((fetchSpy.mock.calls[0]?.[1] ?? {}) as RequestInit).body).toBe(BODY);
    expect(headersSent(fetchSpy)).toMatchObject({
      authorization: `Bearer ${token}`,
      'X-Request-Id': requestId,
    });
  });

  // The gateway answers GraphQL without Access-Control-Allow-Credentials, so a browser would
  // withhold every answer to a request that includes credentials.
  it('never asks the browser to include credentials', async () => {
    const fetchSpy = answer();

    await new UserServiceGraphQLClient().send({
      body: BODY,
      token: buildToken(),
      requestId: crypto.randomUUID(),
    });

    expect(fetchSpy.mock.calls[0]?.[1]).not.toHaveProperty('credentials');
  });

  it('sends no authorization header without a token', async () => {
    const fetchSpy = answer();

    await new UserServiceGraphQLClient().send({
      body: BODY,
      token: null,
      requestId: crypto.randomUUID(),
    });

    expect(Object.keys(headersSent(fetchSpy))).not.toContain('authorization');
  });
});

describe('UserServiceGraphQLClient transport', () => {
  const RUNTIME_URL = 'https://runtime.example/graphql';
  const BUILD_URL = 'https://build.example/graphql';

  const urls = (runtime: string | undefined, build: string | undefined): void => {
    const snapshot = rawEnv.snapshot();
    jest.spyOn(appConfigSource, 'url').mockReturnValue(runtime);
    jest.spyOn(rawEnv, 'snapshot').mockReturnValue({ ...snapshot, graphqlUrl: build });
  };

  const hanging = (): jest.SpyInstance =>
    jest.spyOn(globalThis, 'fetch').mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          );
        })
    );

  const signalSent = (fetchSpy: jest.SpyInstance): AbortSignal =>
    ((fetchSpy.mock.calls[0]?.[1] ?? {}) as RequestInit).signal as AbortSignal;

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('posts JSON with the request and session correlation headers', async () => {
    const fetchSpy = answer();
    const requestId = crypto.randomUUID();

    await new UserServiceGraphQLClient().send({ body: BODY, token: null, requestId });

    const init = (fetchSpy.mock.calls[0]?.[1] ?? {}) as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      accept: '*/*',
      'content-type': 'application/json',
      'X-Request-Id': requestId,
      'X-Correlation-Id': sessionCorrelation.id(),
    });
  });

  it.each([
    ['the runtime URL over the build-time one', RUNTIME_URL, BUILD_URL, RUNTIME_URL],
    ['the build-time URL without a runtime one', undefined, BUILD_URL, BUILD_URL],
  ])('sends to %s', async (_name, runtime, build, expected) => {
    urls(runtime, build);
    const fetchSpy = answer();

    await new UserServiceGraphQLClient().send({
      body: BODY,
      token: null,
      requestId: crypto.randomUUID(),
    });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe(expected);
  });

  it('falls back to the local Apollo mock outside production', async () => {
    urls(undefined, '');
    jest.spyOn(rawEnv, 'nodeEnv').mockReturnValue('development');
    const fetchSpy = answer();

    await new UserServiceGraphQLClient().send({
      body: BODY,
      token: null,
      requestId: crypto.randomUUID(),
    });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe('http://localhost:4000/graphql');
  });

  it('refuses to default to localhost in production', async () => {
    urls(undefined, undefined);
    jest.spyOn(rawEnv, 'nodeEnv').mockReturnValue('production');
    const fetchSpy = answer();

    await expect(
      new UserServiceGraphQLClient().send({
        body: BODY,
        token: null,
        requestId: crypto.randomUUID(),
      })
    ).rejects.toThrow(
      'A GraphQL URL must be defined in production environment. Cannot default to localhost.'
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['the configured deadline', '50', 50],
    ['the default deadline for no setting', undefined, 10_000],
    ['the default deadline for a non-number', 'soon', 10_000],
    ['the default deadline for zero', '0', 10_000],
    ['the default deadline for a negative value', '-5', 10_000],
    ['the default deadline for a fraction', '1.5', 10_000],
  ])('times out after %s', async (_name, setting, timeoutMs) => {
    jest.useFakeTimers();
    jest.spyOn(rawEnv, 'requestTimeoutMs').mockReturnValue(setting);
    const fetchSpy = hanging();
    const sent = new UserServiceGraphQLClient().send({
      body: BODY,
      token: null,
      requestId: crypto.randomUUID(),
    });
    const settled = sent.catch((caught: unknown) => caught);

    jest.advanceTimersByTime(timeoutMs - 1);
    expect(signalSent(fetchSpy).aborted).toBe(false);
    jest.advanceTimersByTime(1);

    const caught = await settled;
    expect(caught).toBeInstanceOf(ApiError);
    expect(caught).toMatchObject({
      message: 'Request timed out',
      code: ApiErrorCodes.TIMEOUT,
      status: 0,
    });
    expect((caught as ApiError).cause).toBeInstanceOf(DOMException);
  });

  it('passes on a failure that is not its own deadline', async () => {
    const failure = new TypeError('Failed to fetch');
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(failure);

    await expect(
      new UserServiceGraphQLClient().send({
        body: BODY,
        token: null,
        requestId: crypto.randomUUID(),
      })
    ).rejects.toBe(failure);
  });

  it('stops the deadline once the answer is read', async () => {
    jest.useFakeTimers();
    const fetchSpy = answer();

    await new UserServiceGraphQLClient().send({
      body: BODY,
      token: null,
      requestId: crypto.randomUUID(),
    });
    jest.advanceTimersByTime(10_000);

    expect(signalSent(fetchSpy).aborted).toBe(false);
  });
});
