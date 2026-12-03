import { ApolloServer } from '@apollo/server';

import {
  buildClientMutationId,
  buildEmail,
  buildFullName,
  buildPassword,
  buildTotpCode,
} from '@tests/builders';

import { formatError } from '../../docker/apollo-server/lib/format-error';
import { resolvers } from '../../docker/apollo-server/lib/resolvers';
import { resetAccountTwoFactor } from '../../docker/apollo-server/lib/two-factor-resolvers';

import {
  assertSingleResponse,
  PASSWORD_RESET_SDL,
  PINNED_SDL_FIXTURE,
  PROFILE_SDL_FIXTURE,
  SOCIAL_SDL,
  type SingleBody,
} from './mock-schema-fixtures';
import {
  COMPLETE,
  CONFIRM,
  DISABLE,
  SIGN_IN,
  TWO_FACTOR_SDL_FIXTURES,
} from './two-factor-fixtures';

const SEEDED_ID = '/api/users/0193a9e2-7c1d-7d8e-9f3a-5b6c7d8e9f01';
const SEEDED_EMAIL = 'olena.petrenko@example.com';
const SEEDED_NAME = 'Олена Петренко';

const USER_FIELDS =
  'id email initials confirmed twoFactorEnabled hasPassword pendingEmail avatarUrl';

const ACCOUNT_FIELDS = {
  twoFactorEnabled: false,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
};

const SEEDED_USER = {
  id: SEEDED_ID,
  email: SEEDED_EMAIL,
  initials: SEEDED_NAME,
  confirmed: true,
  ...ACCOUNT_FIELDS,
};

const CURRENT_USER = `
  query CurrentUser {
    meUser { ${USER_FIELDS} }
  }
`;

const USERS_CONNECTION = `
  query Users {
    users(first: 1) {
      edges {
        cursor
        node { id email initials confirmed }
      }
    }
  }
`;

const UPDATE_USER = `
  mutation UpdateUser($input: updateUserInput!) {
    updateUser(input: $input) {
      user { ${USER_FIELDS} }
      clientMutationId
    }
  }
`;

const RESEND_EMAIL = `
  mutation ResendEmailToUser($input: resendEmailToUserInput!) {
    resendEmailToUser(input: $input) {
      user { id confirmed }
    }
  }
`;

const execute = async (
  server: ApolloServer,
  query: string,
  input?: Record<string, string>
): Promise<SingleBody['singleResult']> => {
  const response = await server.executeOperation({
    query,
    ...(input ? { variables: { input } } : {}),
  });
  assertSingleResponse(response.body);
  return response.body.singleResult;
};

const CURRENT_PASSWORD = buildPassword();

const update = (
  server: ApolloServer,
  input: Record<string, string>
): Promise<SingleBody['singleResult']> =>
  execute(server, UPDATE_USER, { password: CURRENT_PASSWORD, ...input });

describe('profile operations on the stateless mock', () => {
  let server: ApolloServer;

  beforeEach(async () => {
    resetAccountTwoFactor();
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

  it('answers meUser with the seeded user and its account fields', async () => {
    const result = await execute(server, CURRENT_USER);

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({ meUser: SEEDED_USER });
  });

  it('still answers users(first: 1) with the seeded user and a cursor', async () => {
    const result = await execute(server, USERS_CONNECTION);

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      users: {
        edges: [
          {
            cursor: expect.any(String),
            node: { id: SEEDED_ID, email: SEEDED_EMAIL, initials: SEEDED_NAME, confirmed: true },
          },
        ],
      },
    });
  });

  it.each([
    ['a plain sign-in', [[SIGN_IN, { email: buildEmail(), password: buildPassword() }]], false],
    [
      'a challenged sign-in and its completion',
      [
        [SIGN_IN, { email: '2fa@example.com', password: buildPassword() }],
        [COMPLETE, { pendingSessionId: 'pending', twoFactorCode: buildTotpCode() }],
      ],
      true,
    ],
    ['a confirmed setup', [[CONFIRM, { twoFactorCode: buildTotpCode() }]], true],
    [
      'a confirmed setup and a disable',
      [
        [CONFIRM, { twoFactorCode: buildTotpCode() }],
        [DISABLE, { twoFactorCode: buildTotpCode() }],
      ],
      false,
    ],
  ] as const)(
    'reports twoFactorEnabled after %s in meUser and updateUser',
    async (_name, steps, enabled) => {
      await steps.reduce<Promise<unknown>>(
        (done, [query, input]) => done.then(() => execute(server, query, { ...input })),
        Promise.resolve()
      );

      const read = await execute(server, CURRENT_USER);
      const saved = await update(server, { id: SEEDED_ID });

      expect(read.data).toEqual({ meUser: { ...SEEDED_USER, twoFactorEnabled: enabled } });
      expect(saved.data).toMatchObject({ updateUser: { user: { twoFactorEnabled: enabled } } });
    }
  );

  it('answers the same seeded user on every request', async () => {
    const first = await execute(server, CURRENT_USER);
    const second = await execute(server, CURRENT_USER);

    expect(second.data).toEqual(first.data);
  });

  it('refuses an update whose id is not the seeded IRI with a coded 403', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await update(server, {
      id: '/api/users/someone-else',
      initials: buildFullName(),
    });

    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0]?.message).toBe('Access Denied.');
    expect(result.errors?.[0]?.extensions).toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('rejects an invalid e-mail with a coded email violation at 422', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await update(server, { id: SEEDED_ID, email: 'not-an-email' });

    expect(result.errors?.[0]?.message).toBe('email: This value is not a valid email address.');
    expect(result.errors?.[0]?.extensions).toMatchObject({
      code: 'VALIDATION_FAILED',
      status: 422,
    });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('rejects an e-mail longer than 254 characters', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const tooLong = `${'a'.repeat(250)}@example.com`;

    const result = await update(server, { id: SEEDED_ID, email: tooLong });

    expect(result.errors?.[0]?.message).toBe('email: This value is not a valid email address.');
    expect(result.errors?.[0]?.extensions).toMatchObject({
      code: 'VALIDATION_FAILED',
      status: 422,
    });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('applies the sent initials and keeps the seeded e-mail confirmed', async () => {
    const initials = buildFullName();
    const clientMutationId = buildClientMutationId();

    const result = await update(server, {
      id: SEEDED_ID,
      initials,
      clientMutationId,
    });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      updateUser: {
        user: { ...SEEDED_USER, initials },
        clientMutationId,
      },
    });
  });

  it('applies a new e-mail and marks it unconfirmed', async () => {
    const email = buildEmail();

    const result = await update(server, { id: SEEDED_ID, email });

    expect(result.data).toEqual({
      updateUser: {
        user: { ...SEEDED_USER, email, confirmed: false },
        clientMutationId: null,
      },
    });
  });

  it('accepts a new password and the current password without storing anything', async () => {
    const result = await update(server, {
      id: SEEDED_ID,
      newPassword: buildPassword(),
    });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      updateUser: {
        user: SEEDED_USER,
        clientMutationId: null,
      },
    });
  });

  it('starts every update again from the seed', async () => {
    await update(server, { id: SEEDED_ID, email: buildEmail() });

    const second = await update(server, { id: SEEDED_ID, initials: buildFullName() });

    expect(second.data).toMatchObject({
      updateUser: { user: { email: SEEDED_EMAIL, confirmed: true } },
    });
  });

  it('answers a resend with the seeded user id and an unconfirmed address', async () => {
    const result = await execute(server, RESEND_EMAIL, { id: SEEDED_ID });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      resendEmailToUser: { user: { id: SEEDED_ID, confirmed: false } },
    });
  });

  it('refuses a resend whose id is not the seeded IRI with the same coded 403', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await execute(server, RESEND_EMAIL, { id: '/api/users/someone-else' });

    expect(result.data).toEqual({ resendEmailToUser: null });
    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0]?.message).toBe('Access Denied.');
    expect(result.errors?.[0]?.extensions).toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('echoes the clientMutationId of a resend', async () => {
    const clientMutationId = buildClientMutationId();
    const query = `
      mutation ResendEmailToUser($input: resendEmailToUserInput!) {
        resendEmailToUser(input: $input) { clientMutationId }
      }
    `;

    const result = await execute(server, query, { id: SEEDED_ID, clientMutationId });

    expect(result.data).toEqual({ resendEmailToUser: { clientMutationId } });
  });

  it('keeps createUser, password reset, 2FA and social operations beside the profile ones', () => {
    expect(Object.keys(resolvers.Mutation).sort()).toEqual([
      'completeSocialSignInUser',
      'completeTwoFactorUser',
      'confirmPasswordResetUser',
      'confirmTwoFactorUser',
      'createUser',
      'disableTwoFactorUser',
      'initiateSocialSignInUser',
      'refreshTokenUser',
      'regenerateRecoveryCodesUser',
      'requestPasswordResetUser',
      'resendEmailToUser',
      'setupTwoFactorUser',
      'signInUser',
      'unlinkSocialIdentityUser',
      'updateUser',
    ]);
    expect(Object.keys(resolvers.Query)).toEqual(['users', 'meUser', 'socialIdentities']);
  });
});
