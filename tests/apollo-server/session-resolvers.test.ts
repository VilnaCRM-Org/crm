import { ApolloServer } from '@apollo/server';

import { buildClientMutationId, buildEmail, buildPassword, buildTotpCode } from '@tests/builders';

import { formatError } from '../../docker/apollo-server/lib/format-error';
import { resolvers } from '../../docker/apollo-server/lib/resolvers';
import { sessionResolvers } from '../../docker/apollo-server/lib/session-resolvers';
import {
  issueSessionTokens,
  resetSessionTokens,
} from '../../docker/apollo-server/lib/session-tokens';

import { assertSingleResponse, REFRESH_TOKEN_SDL, type SingleBody } from './mock-schema-fixtures';
import { COMPLETE, SIGN_IN, TWO_FACTOR_TYPE_DEFS } from './two-factor-fixtures';

const REFRESH = `
  mutation RefreshTokenUser($input: refreshTokenUserInput!) {
    refreshTokenUser(input: $input) {
      user { success twoFactorEnabled accessToken refreshToken pendingSessionId }
      clientMutationId
    }
  }
`;

const ACCESS_TOKEN = /^mock-access-[0-9a-f-]{36}$/u;
const REFRESH_TOKEN = /^mock-refresh-[0-9a-f-]{36}$/u;

type Result = SingleBody['singleResult'];

const execute = async (
  server: ApolloServer,
  query: string,
  input: Record<string, string>
): Promise<Result> => {
  const response = await server.executeOperation({ query, variables: { input } });
  assertSingleResponse(response.body);
  return response.body.singleResult;
};

const refreshTokenOf = (result: Result, operation: string): string => {
  const payload = result.data?.[operation] as { user: { refreshToken: string } } | undefined;
  return payload?.user.refreshToken ?? '';
};

const expectRefused = (result: Result): void => {
  expect(result.errors).toHaveLength(1);
  expect(result.errors?.[0]?.message).toBe('Invalid refresh token.');
  expect(result.errors?.[0]?.extensions).toEqual({ code: 'UNAUTHORIZED', status: 401 });
  expect(result.data).toEqual({ refreshTokenUser: null });
};

describe('refreshTokenUser contract of user-service v2.9.2', () => {
  it('declares the refresh mutation and its fifteen payload fields', () => {
    expect(REFRESH_TOKEN_SDL).toContain(
      'refreshTokenUser(input: refreshTokenUserInput!): refreshTokenUserPayload'
    );
    expect(REFRESH_TOKEN_SDL).toMatch(
      /input refreshTokenUserInput \{\s+clientMutationId: String\s+refreshToken: String!\s+\}/u
    );
    expect(REFRESH_TOKEN_SDL.match(/^ {2}\w+: /gmu)).toHaveLength(19);
  });
});

describe('session tokens on the mock', () => {
  let server: ApolloServer;

  beforeEach(async () => {
    resetSessionTokens();
    server = new ApolloServer({
      typeDefs: TWO_FACTOR_TYPE_DEFS,
      resolvers,
      formatError,
    });
    await server.start();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await server.stop();
  });

  it('spreads the refresh resolver into the shared mutation map', () => {
    expect(Object.keys(sessionResolvers.Mutation)).toEqual(['refreshTokenUser']);
    expect(resolvers.Mutation).toHaveProperty(
      'refreshTokenUser',
      sessionResolvers.Mutation.refreshTokenUser
    );
  });

  it('issues a different token pair on every sign-in', async () => {
    const input = { email: buildEmail(), password: buildPassword() };

    const first = await execute(server, SIGN_IN, input);
    const second = await execute(server, SIGN_IN, input);

    expect(refreshTokenOf(first, 'signInUser')).toMatch(REFRESH_TOKEN);
    expect(refreshTokenOf(second, 'signInUser')).not.toBe(refreshTokenOf(first, 'signInUser'));
  });

  it('rotates a signed-in refresh token into a new pair', async () => {
    const signedIn = await execute(server, SIGN_IN, {
      email: buildEmail(),
      password: buildPassword(),
    });
    const refreshToken = refreshTokenOf(signedIn, 'signInUser');
    const clientMutationId = buildClientMutationId();

    const result = await execute(server, REFRESH, { refreshToken, clientMutationId });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      refreshTokenUser: {
        user: {
          success: true,
          twoFactorEnabled: null,
          accessToken: expect.stringMatching(ACCESS_TOKEN),
          refreshToken: expect.stringMatching(REFRESH_TOKEN),
          pendingSessionId: null,
        },
        clientMutationId,
      },
    });
    expect(refreshTokenOf(result, 'refreshTokenUser')).not.toBe(refreshToken);
  });

  it('refuses a superseded refresh token and keeps its successor valid', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const signedIn = await execute(server, COMPLETE, {
      pendingSessionId: buildClientMutationId(),
      twoFactorCode: buildTotpCode(),
    });
    const superseded = refreshTokenOf(signedIn, 'completeTwoFactorUser');
    const rotated = await execute(server, REFRESH, { refreshToken: superseded });

    expectRefused(await execute(server, REFRESH, { refreshToken: superseded }));
    const next = await execute(server, REFRESH, {
      refreshToken: refreshTokenOf(rotated, 'refreshTokenUser'),
    });
    expect(next.errors).toBeUndefined();
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('refuses a refresh token it never issued', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    expectRefused(await execute(server, REFRESH, { refreshToken: buildPassword() }));
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it('forgets every issued refresh token on reset', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { refreshToken } = issueSessionTokens();

    resetSessionTokens();

    expectRefused(await execute(server, REFRESH, { refreshToken }));
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  it.each(['', '   '])(
    'rejects the blank refresh token %p with a coded violation',
    async (refreshToken) => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      const result = await execute(server, REFRESH, { refreshToken });

      expect(result.errors?.[0]?.message).toBe('refreshToken: This value should not be blank.');
      expect(result.errors?.[0]?.extensions).toMatchObject({
        code: 'VALIDATION_FAILED',
        status: 422,
        violations: [{ path: 'refreshToken', message: 'This value should not be blank.' }],
      });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    }
  );
});
