import { ApolloServer } from '@apollo/server';

import {
  buildClientMutationId,
  buildEmail,
  buildFullName,
  buildPassword,
  buildRecoveryCode,
  buildTotpCode,
} from '@tests/builders';

import { formatError } from '../../docker/apollo-server/lib/format-error';
import {
  avatarUrlOfAccount,
  recordAvatarUrl,
  recordSignIn,
  resetProfileAccount,
  SUDO_WINDOW_MS,
} from '../../docker/apollo-server/lib/profile-account';
import {
  currentUser,
  WRONG_TWO_FACTOR_CODE,
} from '../../docker/apollo-server/lib/profile-resolvers';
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

const SET_PASSWORD = `
  mutation SetPasswordUser($input: setPasswordUserInput!) {
    setPasswordUser(input: $input) {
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
    resetProfileAccount();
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

  const signInWithTwoFactor = async (): Promise<void> => {
    await execute(server, SIGN_IN, { email: '2fa@example.com', password: buildPassword() });
    await execute(server, COMPLETE, {
      pendingSessionId: 'pending',
      twoFactorCode: buildTotpCode(),
    });
  };

  const changeEmail = (
    email: string,
    extra: Record<string, string> = {}
  ): Promise<SingleBody['singleResult']> =>
    execute(server, UPDATE_USER, { id: SEEDED_ID, email, ...extra });

  const expectRefusal = (
    result: SingleBody['singleResult'],
    message: string,
    extensions: Record<string, unknown>
  ): void => {
    expect(result.errors).toHaveLength(1);
    expect(result.errors?.[0]?.message).toBe(message);
    expect(result.errors?.[0]?.extensions).toMatchObject(extensions);
  };

  it('renames without a password', async () => {
    const initials = buildFullName();

    const result = await execute(server, UPDATE_USER, { id: SEEDED_ID, initials });

    expect(result.errors).toBeUndefined();
    expect(result.data).toMatchObject({ updateUser: { user: { initials, email: SEEDED_EMAIL } } });
  });

  it('requests an e-mail change after a recent sign-in, keeping the old address', async () => {
    recordSignIn(true);
    const email = buildEmail();

    const result = await changeEmail(email);
    const read = await execute(server, CURRENT_USER);

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      updateUser: {
        user: { ...SEEDED_USER, pendingEmail: email },
        clientMutationId: null,
      },
    });
    expect(read.data).toEqual({ meUser: { ...SEEDED_USER, pendingEmail: email } });
  });

  it('withdraws a pending change when the current address is sent again', async () => {
    recordSignIn(true);
    await changeEmail(buildEmail());

    const result = await changeEmail(SEEDED_EMAIL.toUpperCase());

    expect(result.errors).toBeUndefined();
    expect(result.data).toMatchObject({ updateUser: { user: { pendingEmail: null } } });
  });

  it('refuses an e-mail change without any sign-in as re-authentication required', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await changeEmail(buildEmail());

    expectRefusal(result, 'Re-authentication required.', {
      code: 'REAUTHENTICATION_REQUIRED',
      status: 403,
    });
    expect((await execute(server, CURRENT_USER)).data).toEqual({ meUser: SEEDED_USER });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it.each([
    ['at the end of the window', 0, true],
    ['one millisecond after it', 1, false],
  ])('treats a sign-in %s as recent: %s', async (_name, extra, accepted) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    recordSignIn(true);
    now.mockReturnValue(1_000_000 + SUDO_WINDOW_MS + extra);

    const result = await changeEmail(buildEmail());

    expect(result.errors === undefined).toBe(accepted);
    expect(consoleError).toHaveBeenCalledTimes(accepted ? 0 : 1);
  });

  it('asks for the two-factor code when two-factor authentication is on', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await signInWithTwoFactor();

    const result = await changeEmail(buildEmail());

    expectRefusal(result, 'Two-factor code required.', { code: 'FORBIDDEN', status: 403 });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it.each([WRONG_TWO_FACTOR_CODE, '12345', 'ABCD-EFG'])(
    'answers the code %s as an invalid two-factor code',
    async (twoFactorCode) => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      await signInWithTwoFactor();

      const result = await changeEmail(buildEmail(), { twoFactorCode });

      expectRefusal(result, 'Invalid two-factor code.', {
        code: 'TWO_FACTOR_CODE_INVALID',
        status: 401,
      });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    }
  );

  it.each([
    ['an app code', buildTotpCode()],
    ['a recovery code', buildRecoveryCode()],
  ])('accepts %s for an e-mail change with two-factor authentication on', async (_n, code) => {
    await signInWithTwoFactor();
    const email = buildEmail();

    const result = await changeEmail(email, { twoFactorCode: code });

    expect(result.errors).toBeUndefined();
    expect(result.data).toMatchObject({
      updateUser: { user: { pendingEmail: email, twoFactorEnabled: true } },
    });
  });

  it('accepts a new password with the current password', async () => {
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

  it.each([
    ['without the current password', true, { newPassword: buildPassword() }],
    ['on an account without a password', false, { newPassword: buildPassword(), password: 'x' }],
  ])('refuses a new password %s', async (_name, hasPassword, input) => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    recordSignIn(hasPassword);

    const result = await execute(server, UPDATE_USER, { id: SEEDED_ID, ...input });

    expectRefusal(result, 'Old password is invalid', { code: 'INVALID_PASSWORD', status: 400 });
    expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
  });

  it('does not store the sent initials', async () => {
    await execute(server, UPDATE_USER, { id: SEEDED_ID, initials: buildFullName() });

    const read = await execute(server, CURRENT_USER);

    expect(read.data).toEqual({ meUser: SEEDED_USER });
  });

  describe('setPasswordUser', () => {
    const setPassword = (input: Record<string, string> = {}): Promise<SingleBody['singleResult']> =>
      execute(server, SET_PASSWORD, { id: SEEDED_ID, newPassword: buildPassword(), ...input });

    it('sets a first password after a recent social sign-in', async () => {
      recordSignIn(false);
      const clientMutationId = buildClientMutationId();

      const result = await setPassword({ clientMutationId });
      const read = await execute(server, CURRENT_USER);

      expect(result.errors).toBeUndefined();
      expect(result.data).toEqual({
        setPasswordUser: { user: { ...SEEDED_USER, hasPassword: true }, clientMutationId },
      });
      expect(read.data).toEqual({ meUser: SEEDED_USER });
    });

    it('reports a social account without a password in meUser', async () => {
      recordSignIn(false);

      const read = await execute(server, CURRENT_USER);

      expect(read.data).toEqual({ meUser: { ...SEEDED_USER, hasPassword: false } });
    });

    it.each([
      ['an account that has a password', true, 0],
      ['a second call', false, 1],
    ])('refuses %s with PASSWORD_ALREADY_SET', async (_name, hasPassword, earlierCalls) => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      recordSignIn(hasPassword);
      await Promise.all(Array.from({ length: earlierCalls }, () => setPassword()));

      const result = await setPassword();

      expectRefusal(result, 'Password is already set', {
        code: 'PASSWORD_ALREADY_SET',
        status: 409,
      });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    });

    it('refuses a stale sign-in as re-authentication required', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
      recordSignIn(false);
      now.mockReturnValue(1_000_001 + SUDO_WINDOW_MS);

      const result = await setPassword();

      expectRefusal(result, 'Re-authentication required.', {
        code: 'REAUTHENTICATION_REQUIRED',
        status: 403,
      });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    });

    it('asks for the two-factor code when two-factor authentication is on', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      await signInWithTwoFactor();
      recordSignIn(false);

      const missing = await setPassword();
      const sent = await setPassword({ twoFactorCode: buildTotpCode() });

      expectRefusal(missing, 'Two-factor code required.', { code: 'FORBIDDEN', status: 403 });
      expect(sent.errors).toBeUndefined();
      expect(consoleError).toHaveBeenCalledTimes(1);
    });

    it('rejects a blank new password with a newPassword violation', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      recordSignIn(false);

      const result = await setPassword({ newPassword: ' ' });

      expectRefusal(result, 'newPassword: This value should not be blank.', {
        code: 'VALIDATION_FAILED',
        status: 422,
      });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    });

    it('refuses an id that is not the seeded IRI with a coded 403', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      recordSignIn(false);

      const result = await setPassword({ id: '/api/users/someone-else' });

      expectRefusal(result, 'Access Denied.', { code: 'FORBIDDEN', status: 403 });
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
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

  describe('removeAvatarUser', () => {
    const REMOVE_AVATAR = `
      mutation RemoveAvatarUser($input: removeAvatarUserInput!) {
        removeAvatarUser(input: $input) { user { id avatarUrl } clientMutationId }
      }
    `;

    it('clears a stored avatar and answers the user without one', async () => {
      const clientMutationId = buildClientMutationId();
      recordAvatarUrl('http://localhost:8080/api/avatars/0123456789abcdef0123456789abcdef.webp');

      const result = await execute(server, REMOVE_AVATAR, { id: SEEDED_ID, clientMutationId });

      expect(result.errors).toBeUndefined();
      expect(result.data).toEqual({
        removeAvatarUser: { user: { id: SEEDED_ID, avatarUrl: null }, clientMutationId },
      });
      expect(avatarUrlOfAccount()).toBeNull();
    });

    it('answers a null clientMutationId when none was sent', async () => {
      const result = await execute(server, REMOVE_AVATAR, { id: SEEDED_ID });

      expect(result.data).toEqual({
        removeAvatarUser: { user: { id: SEEDED_ID, avatarUrl: null }, clientMutationId: null },
      });
    });

    it('refuses another user with the coded 403 and keeps the avatar', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const avatarUrl = 'http://localhost:8080/api/avatars/fedcba9876543210fedcba9876543210.webp';
      recordAvatarUrl(avatarUrl);

      const result = await execute(server, REMOVE_AVATAR, { id: '/api/users/someone-else' });

      expect(result.data).toEqual({ removeAvatarUser: null });
      expect(result.errors?.[0]?.extensions).toMatchObject({ code: 'FORBIDDEN', status: 403 });
      expect(avatarUrlOfAccount()).toBe(avatarUrl);
      expect(consoleError).toHaveBeenCalledWith('GraphQL Error:', expect.anything());
    });

    it('reports the stored avatar on meUser and forgets it on reset', async () => {
      const avatarUrl = 'http://localhost:8080/api/avatars/00112233445566778899aabbccddeeff.webp';
      recordAvatarUrl(avatarUrl);

      expect(currentUser().avatarUrl).toBe(avatarUrl);
      resetProfileAccount();
      expect(currentUser().avatarUrl).toBeNull();
    });
  });

  it('keeps the account, recovery, e-mail link, 2FA and social operations', () => {
    expect(Object.keys(resolvers.Mutation).sort()).toEqual([
      'cancelEmailChangeUser',
      'completeSocialSignInUser',
      'completeTwoFactorUser',
      'confirmEmailChangeUser',
      'confirmPasswordResetUser',
      'confirmTwoFactorUser',
      'confirmUser',
      'createUser',
      'disableTwoFactorUser',
      'initiateSocialSignInUser',
      'refreshTokenUser',
      'regenerateRecoveryCodesUser',
      'removeAvatarUser',
      'requestPasswordResetUser',
      'resendEmailToUser',
      'setPasswordUser',
      'setupTwoFactorUser',
      'signInUser',
      'unlinkSocialIdentityUser',
      'updateUser',
    ]);
    expect(Object.keys(resolvers.Query)).toEqual(['users', 'meUser', 'socialIdentities']);
  });
});
