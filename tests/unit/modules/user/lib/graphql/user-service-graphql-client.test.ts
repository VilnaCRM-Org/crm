import UserServiceGraphQLClient from '@/modules/user/lib/graphql/user-service-graphql-client';
import { buildToken } from '@tests/builders';

const BODY = '{"query":"{ __typename }"}';

const answer = (): jest.SpyInstance =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"data":{}}', { status: 200 }));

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
