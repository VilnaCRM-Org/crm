import { ApolloServer } from '@apollo/server';

import { buildClientMutationId, buildEmail, buildPassword } from '@tests/builders';

import {
  consumeEmailChangeToken,
  issueEmailChangeTokens,
  resetEmailChangeTokens,
} from '../../docker/apollo-server/lib/email-change-tokens';
import {
  EMAIL_TOKEN_FIXTURES,
  emailTokenResolvers,
} from '../../docker/apollo-server/lib/email-token-resolvers';
import { formatError } from '../../docker/apollo-server/lib/format-error';
import {
  pendingEmailOfAccount,
  recordPendingEmail,
  recordSignIn,
  resetProfileAccount,
} from '../../docker/apollo-server/lib/profile-account';
import { SEEDED_USER_ID } from '../../docker/apollo-server/lib/profile-resolvers';
import { resolvers } from '../../docker/apollo-server/lib/resolvers';
import { resetSessionTokens } from '../../docker/apollo-server/lib/session-tokens';

import {
  assertSingleResponse,
  EMAIL_TOKEN_SDL,
  PASSWORD_RESET_SDL,
  PINNED_SDL_FIXTURE,
  PROFILE_SDL_FIXTURE,
  SOCIAL_SDL,
  type SingleBody,
} from './mock-schema-fixtures';
import { SIGN_IN, TWO_FACTOR_SDL_FIXTURES } from './two-factor-fixtures';

type Result = SingleBody['singleResult'];

const CONFIRM_USER = `
  mutation ConfirmUser($input: confirmUserInput!) {
    confirmUser(input: $input) { user { id confirmed } clientMutationId }
  }
`;

const CONFIRM_CHANGE = `
  mutation ConfirmEmailChangeUser($input: confirmEmailChangeUserInput!) {
    confirmEmailChangeUser(input: $input) { user { id } clientMutationId }
  }
`;

const CANCEL_CHANGE = `
  mutation CancelEmailChangeUser($input: cancelEmailChangeUserInput!) {
    cancelEmailChangeUser(input: $input) { user { id } clientMutationId }
  }
`;

const REFRESH = `
  mutation RefreshTokenUser($input: refreshTokenUserInput!) {
    refreshTokenUser(input: $input) { user { refreshToken } }
  }
`;

const UPDATE_EMAIL = `
  mutation UpdateUser($input: updateUserInput!) {
    updateUser(input: $input) { user { pendingEmail } }
  }
`;

const OPERATIONS = [
  ['confirmUser', CONFIRM_USER],
  ['confirmEmailChangeUser', CONFIRM_CHANGE],
  ['cancelEmailChangeUser', CANCEL_CHANGE],
] as const;

const execute = async (
  server: ApolloServer,
  query: string,
  input: Record<string, string>
): Promise<Result> => {
  const response = await server.executeOperation({ query, variables: { input } });
  assertSingleResponse(response.body);
  return response.body.singleResult;
};

const expectRefused = (result: Result, operation: string, extensions: object): void => {
  expect(result.errors).toHaveLength(1);
  expect(result.errors?.[0]?.extensions).toEqual(extensions);
  expect(result.data).toEqual({ [operation]: null });
};

describe('the e-mail token SDL of user-service v2.9.2', () => {
  it('declares the three public token mutations with a token-only input', () => {
    ['confirmUser', 'confirmEmailChangeUser', 'cancelEmailChangeUser'].forEach((operation) => {
      expect(EMAIL_TOKEN_SDL).toContain(`${operation}(input: ${operation}Input!)`);
      expect(EMAIL_TOKEN_SDL).toMatch(
        new RegExp(
          `input ${operation}Input \\{\\s+clientMutationId: String\\s+token: String!\\s+\\}`
        )
      );
    });
  });
});

describe('e-mail token operations on the mock', () => {
  let server: ApolloServer;
  let consoleError: jest.SpyInstance;

  beforeEach(async () => {
    resetProfileAccount();
    resetEmailChangeTokens();
    resetSessionTokens();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    server = new ApolloServer({
      typeDefs: [
        PINNED_SDL_FIXTURE,
        PROFILE_SDL_FIXTURE,
        PASSWORD_RESET_SDL,
        ...TWO_FACTOR_SDL_FIXTURES,
        ...SOCIAL_SDL,
      ],
      resolvers,
      formatError,
    });
    await server.start();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await server.stop();
  });

  it('spreads the three resolvers into the shared mutation map', () => {
    expect(Object.keys(emailTokenResolvers.Mutation)).toEqual(OPERATIONS.map(([name]) => name));
    OPERATIONS.forEach(([name]) => {
      expect(resolvers.Mutation).toHaveProperty(name, emailTokenResolvers.Mutation[name]);
    });
  });

  it('confirms the sign-up with the documented demo token', async () => {
    const clientMutationId = buildClientMutationId();

    const result = await execute(server, CONFIRM_USER, {
      token: EMAIL_TOKEN_FIXTURES.confirmEmail,
      clientMutationId,
    });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      confirmUser: { user: { id: SEEDED_USER_ID, confirmed: true }, clientMutationId },
    });
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('echoes a missing clientMutationId as null on a confirmed sign-up', async () => {
    const result = await execute(server, CONFIRM_USER, {
      token: EMAIL_TOKEN_FIXTURES.confirmEmail,
    });

    expect(result.data).toEqual({
      confirmUser: { user: { id: SEEDED_USER_ID, confirmed: true }, clientMutationId: null },
    });
  });

  it('answers CONFIRMATION_TOKEN_NOT_FOUND for any other confirmation token', async () => {
    const result = await execute(server, CONFIRM_USER, {
      token: EMAIL_TOKEN_FIXTURES.emailChangeConfirm,
    });

    expectRefused(result, 'confirmUser', { code: 'CONFIRMATION_TOKEN_NOT_FOUND', status: 404 });
    expect(result.errors?.[0]?.message).toBe('Token not found');
  });

  it.each(OPERATIONS)('rejects a blank token on %s as a token violation', async (name, query) => {
    const result = await execute(server, query, { token: '  ' });

    expectRefused(result, name, {
      code: 'VALIDATION_FAILED',
      status: 422,
      violations: [{ path: 'token', message: 'This value should not be blank.' }],
    });
  });

  it.each(OPERATIONS)('answers the rate-limit token on %s with HTTP 429', async (name, query) => {
    const response = await server.executeOperation({
      query,
      variables: { input: { token: EMAIL_TOKEN_FIXTURES.rateLimited } },
    });

    assertSingleResponse(response.body);
    expect(response.http.status).toBe(429);
    expectRefused(response.body.singleResult, name, {
      code: 'TOO_MANY_REQUESTS',
      status: 429,
    });
  });

  it.each([
    ['confirmEmailChangeUser', CONFIRM_CHANGE],
    ['cancelEmailChangeUser', CANCEL_CHANGE],
  ] as const)(
    'answers EMAIL_CHANGE_TOKEN_NOT_FOUND for an unknown token on %s',
    async (name, query) => {
      const result = await execute(server, query, { token: EMAIL_TOKEN_FIXTURES.confirmEmail });

      expectRefused(result, name, { code: 'EMAIL_CHANGE_TOKEN_NOT_FOUND', status: 404 });
      expect(result.errors?.[0]?.message).toBe('Email change token not found');
    }
  );

  it.each([
    [EMAIL_TOKEN_FIXTURES.emailChangeExpired, 'EMAIL_CHANGE_TOKEN_EXPIRED', 400],
    [EMAIL_TOKEN_FIXTURES.emailChangeTaken, 'EMAIL_ALREADY_REGISTERED', 409],
  ])('refuses %s with %s and discards the pending change', async (token, code, status) => {
    recordPendingEmail(buildEmail());

    const result = await execute(server, CONFIRM_CHANGE, { token });

    expectRefused(result, 'confirmEmailChangeUser', { code, status });
    expect(pendingEmailOfAccount()).toBeNull();
  });

  it('confirms the demo token, clears the pending address and revokes sessions', async () => {
    recordPendingEmail(buildEmail());
    const signedIn = await execute(server, SIGN_IN, {
      email: buildEmail(),
      password: buildPassword(),
    });
    const { refreshToken } = (signedIn.data?.signInUser as { user: { refreshToken: string } }).user;
    const clientMutationId = buildClientMutationId();

    const result = await execute(server, CONFIRM_CHANGE, {
      token: EMAIL_TOKEN_FIXTURES.emailChangeConfirm,
      clientMutationId,
    });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      confirmEmailChangeUser: { user: { id: SEEDED_USER_ID }, clientMutationId },
    });
    expect(pendingEmailOfAccount()).toBeNull();
    const refreshed = await execute(server, REFRESH, { refreshToken });
    expect(refreshed.errors?.[0]?.extensions).toEqual({ code: 'UNAUTHORIZED', status: 401 });
  });

  it('cancels with the demo token and keeps the payload id', async () => {
    recordPendingEmail(buildEmail());

    const result = await execute(server, CANCEL_CHANGE, {
      token: EMAIL_TOKEN_FIXTURES.emailChangeCancel,
    });

    expect(result.data).toEqual({
      cancelEmailChangeUser: { user: { id: SEEDED_USER_ID }, clientMutationId: null },
    });
    expect(pendingEmailOfAccount()).toBeNull();
  });

  it('issues one-shot tokens for an updateUser change and logs both links', async () => {
    const consoleInfo = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    recordSignIn(true);
    const email = buildEmail();

    await execute(server, UPDATE_EMAIL, { id: SEEDED_USER_ID, email });
    const [[line]] = consoleInfo.mock.calls as [[string]];
    const [, confirmation] = /confirm\?token=([0-9a-f]{64})/u.exec(line) ?? [];
    const first = await execute(server, CONFIRM_CHANGE, { token: confirmation ?? '' });
    const second = await execute(server, CONFIRM_CHANGE, { token: confirmation ?? '' });

    expect(line).toContain(`E-mail change requested for ${email}: /email-change/confirm?token=`);
    expect(first.errors).toBeUndefined();
    expect(second.errors?.[0]?.extensions?.code).toBe('EMAIL_CHANGE_TOKEN_NOT_FOUND');
  });
});

describe('the issued e-mail change tokens', () => {
  beforeEach(() => {
    resetEmailChangeTokens();
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('issues two different 64-hex tokens per request', () => {
    const tokens = issueEmailChangeTokens(buildEmail());

    expect(tokens.confirmation).toMatch(/^[0-9a-f]{64}$/u);
    expect(tokens.cancellation).toMatch(/^[0-9a-f]{64}$/u);
    expect(tokens.cancellation).not.toBe(tokens.confirmation);
  });

  it('consumes the cancellation once and voids the confirmation with it', () => {
    const tokens = issueEmailChangeTokens(buildEmail());

    expect(consumeEmailChangeToken(tokens.confirmation, 'cancellation')).toBe(false);
    expect(consumeEmailChangeToken(tokens.cancellation, 'cancellation')).toBe(true);
    expect(consumeEmailChangeToken(tokens.confirmation, 'confirmation')).toBe(false);
  });

  it('forgets earlier tokens when a new change is requested or the mock resets', () => {
    const earlier = issueEmailChangeTokens(buildEmail());
    const later = issueEmailChangeTokens(buildEmail());

    expect(consumeEmailChangeToken(earlier.confirmation, 'confirmation')).toBe(false);
    resetEmailChangeTokens();
    expect(consumeEmailChangeToken(later.confirmation, 'confirmation')).toBe(false);
  });
});
