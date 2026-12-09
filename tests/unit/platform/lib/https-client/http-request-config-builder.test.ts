import HttpRequestConfigBuilder from '@/platform/lib/https-client/http-request-config-builder';
import correlationIdProvider, {
  CorrelationIdProvider,
} from '@/platform/lib/observability/correlation-id-provider';
import sessionCorrelation from '@/platform/lib/observability/session-correlation';

jest.mock('uuid', () => ({ v4: (): string => 'test-request-id' }));

describe('HttpRequestConfigBuilder', () => {
  const builder = new HttpRequestConfigBuilder(correlationIdProvider, sessionCorrelation);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not serialize null bodies into the request payload', () => {
    const config = builder.create('POST', null, undefined);

    expect(config).toEqual({
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'X-Request-Id': 'test-request-id',
        'X-Correlation-Id': 'test-request-id',
      },
    });
  });

  it('adds a generated X-Request-Id correlation header to every request', () => {
    const config = builder.create('GET', undefined, undefined);
    const headers = config.headers as Record<string, string>;

    expect(headers['X-Request-Id']).toBe('test-request-id');
  });

  it('overrides a caller-provided X-Request-Id with the generated correlation id', () => {
    const config = builder.create('GET', undefined, {
      items: [{ name: 'X-Request-Id', value: 'caller-id' }],
    });
    const headers = config.headers as Record<string, string>;

    expect(headers['X-Request-Id']).toBe('test-request-id');
  });

  it('replaces a differently-cased caller correlation header with the generated id', () => {
    const config = builder.create('GET', undefined, {
      items: [{ name: 'x-request-id', value: 'caller-id' }],
    });
    const headers = config.headers as Record<string, string>;

    expect(headers['X-Request-Id']).toBe('test-request-id');
    expect(headers['x-request-id']).toBeUndefined();
  });

  it('takes the header name and the id from the injected correlation-id provider', () => {
    const injected: CorrelationIdProvider = {
      header: 'X-Request-Id',
      currentId: '',
      next: (): string => 'injected-id',
    };

    const config = new HttpRequestConfigBuilder(injected, sessionCorrelation).create(
      'GET',
      undefined,
      { items: [{ name: 'x-request-id', value: 'caller-id' }] }
    );
    const headers = config.headers as Record<string, string>;

    expect(headers['X-Request-Id']).toBe('injected-id');
    expect(headers['x-request-id']).toBeUndefined();
  });

  it('forwards every caller header that is not a correlation header', () => {
    jest.spyOn(sessionCorrelation, 'id').mockReturnValueOnce('test-session-id');
    const config = builder.create('GET', undefined, {
      items: [
        { name: 'X-Tenant', value: 'tenant-a' },
        { name: 'Accept', value: 'text/plain' },
      ],
    });

    expect(config.headers).toEqual({
      'X-Tenant': 'tenant-a',
      Accept: 'text/plain',
      'X-Request-Id': 'test-request-id',
      'X-Correlation-Id': 'test-session-id',
    });
  });

  it('combines repeated caller headers in order instead of keeping only the last', () => {
    jest.spyOn(sessionCorrelation, 'id').mockReturnValueOnce('test-session-id');
    const config = builder.create('GET', undefined, {
      items: [
        { name: 'Accept', value: 'application/json' },
        { name: 'X-Tenant', value: 'tenant-a' },
        { name: 'Accept', value: 'text/plain' },
      ],
    });

    expect(config.headers).toEqual({
      Accept: 'application/json, text/plain',
      'X-Tenant': 'tenant-a',
      'X-Request-Id': 'test-request-id',
      'X-Correlation-Id': 'test-session-id',
    });
  });

  it('forwards a caller header named after an Object.prototype member unchanged', () => {
    jest.spyOn(sessionCorrelation, 'id').mockReturnValueOnce('test-session-id');
    const config = builder.create('GET', undefined, {
      items: [
        { name: 'constructor', value: 'first' },
        { name: 'toString', value: 'second' },
      ],
    });

    expect(config.headers).toEqual({
      constructor: 'first',
      toString: 'second',
      Accept: 'application/json',
      'X-Request-Id': 'test-request-id',
      'X-Correlation-Id': 'test-session-id',
    });
  });

  it('keeps a caller header named __proto__ as an own header', () => {
    const config = builder.create('GET', undefined, {
      items: [{ name: '__proto__', value: 'kept' }],
    });

    expect(Object.getOwnPropertyDescriptor(config.headers, '__proto__')?.value).toBe('kept');
  });

  it('resolves the correlation id per request rather than once per builder', () => {
    const ids = ['first-id', 'second-id'];
    const injected: CorrelationIdProvider = {
      header: 'X-Request-Id',
      currentId: '',
      next: (): string => ids.shift() ?? 'exhausted',
    };
    const perRequestBuilder = new HttpRequestConfigBuilder(injected, sessionCorrelation);

    const firstConfig = perRequestBuilder.create('GET', undefined, undefined);
    const secondConfig = perRequestBuilder.create('GET', undefined, undefined);
    const firstHeaders = firstConfig.headers as Record<string, string>;
    const secondHeaders = secondConfig.headers as Record<string, string>;

    expect(firstHeaders['X-Request-Id']).toBe('first-id');
    expect(secondHeaders['X-Request-Id']).toBe('second-id');
  });
});
