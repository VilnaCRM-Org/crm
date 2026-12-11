import HttpClientFactory from '@/platform/lib/https-client/https-client-factory';
import HTTP_TOKENS from '@/platform/lib/https-client/tokens';
import type { HttpsClient } from '@/platform/types/https-client/https-client';

import container from '../../helpers/platform-test-container';

class StubHttpsClient implements HttpsClient {
  public async get<T>(_url: string): Promise<T | undefined> {
    return undefined;
  }

  public async post<T, R>(_url: string, _data: T): Promise<R | undefined> {
    return undefined;
  }

  public async patch<T, R>(_url: string, _data: T): Promise<R | undefined> {
    return undefined;
  }

  public async put<T, R>(_url: string, _data: T): Promise<R | undefined> {
    return undefined;
  }

  public async delete<T, R>(_url: string, _data?: T): Promise<R | undefined> {
    return undefined;
  }
}

describe('HttpClientFactory Integration', () => {
  it('resolves from the DI container', () => {
    const factory = container.resolve<HttpClientFactory>(HTTP_TOKENS.HttpClientFactory);

    expect(factory).toBeInstanceOf(HttpClientFactory);
  });

  it('registers, instantiates, and caches a client by name', () => {
    const factory = new HttpClientFactory();
    factory.registerClient('primary', StubHttpsClient);

    const first = factory.initiateClient('primary');
    const second = factory.initiateClient('primary');

    expect(first).toBeInstanceOf(StubHttpsClient);
    expect(second).toBe(first);
  });

  it('throws when initiating an unregistered client', () => {
    const factory = new HttpClientFactory();

    expect(() => factory.initiateClient('missing')).toThrow(
      'HttpClient for "missing" not registered.'
    );
  });
});
