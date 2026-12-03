import { GraphQLError } from 'graphql';

import { issueEmailChangeTokens } from './email-change-tokens';
import {
  accountHasPassword,
  assertRecentSignIn,
  avatarUrlOfAccount,
  pendingEmailOfAccount,
  recordAvatarUrl,
  recordPasswordSet,
  recordPendingEmail,
  refuse,
} from './profile-account';
import type {
  RemoveAvatarUserInput,
  ResendEmailToUserInput,
  SetPasswordUserInput,
  UpdateUserInput,
  User,
  UserConnection,
  UserPayload,
} from './types';
import { isWellFormedTwoFactorCode, twoFactorEnabledOfAccount } from './two-factor-resolvers';
import { isValidEmail, MAX_EMAIL_LENGTH, rejectFieldViolation } from './violations';

export const WRONG_TWO_FACTOR_CODE = '000000';

export const SEEDED_USER_ID = '/api/users/0193a9e2-7c1d-7d8e-9f3a-5b6c7d8e9f01';

const SEEDED_USER: User = {
  id: SEEDED_USER_ID,
  email: 'olena.petrenko@example.com',
  initials: 'Олена Петренко',
  confirmed: true,
  twoFactorEnabled: false,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
};

const SEEDED_CURSOR = 'MA==';

export const currentUser = (): User => ({
  ...SEEDED_USER,
  twoFactorEnabled: twoFactorEnabledOfAccount(),
  hasPassword: accountHasPassword(),
  pendingEmail: pendingEmailOfAccount(),
  avatarUrl: avatarUrlOfAccount(),
});

const assertStepUp = (twoFactorCode: string | null | undefined): void => {
  assertRecentSignIn();
  if (!twoFactorEnabledOfAccount()) return;
  const code = twoFactorCode ?? '';
  if (code === '') refuse('Two-factor code required.', 'FORBIDDEN', 403);
  if (!isWellFormedTwoFactorCode(code) || code === WRONG_TWO_FACTOR_CODE) {
    refuse('Invalid two-factor code.', 'TWO_FACTOR_CODE_INVALID', 401);
  }
};

const assertCurrentPassword = ({ password, newPassword }: UpdateUserInput): void => {
  if (password == null && newPassword == null) return;
  if (!password || !accountHasPassword())
    refuse('Old password is invalid', 'INVALID_PASSWORD', 400);
};

const rejectInvalidEmail = (email: string): void => {
  if (email.length > MAX_EMAIL_LENGTH || !isValidEmail(email)) {
    rejectFieldViolation('email', 'This value is not a valid email address.');
  }
};

const requestEmailChange = ({ email, twoFactorCode }: UpdateUserInput): void => {
  if (email == null) return;
  if (email.toLowerCase() === SEEDED_USER.email) return recordPendingEmail(null);
  assertStepUp(twoFactorCode);
  recordPendingEmail(email);
  issueEmailChangeTokens(email);
};

const rejectForeignUser = (id: string): void => {
  if (id !== SEEDED_USER.id) {
    throw new GraphQLError('Access Denied.', {
      extensions: { code: 'FORBIDDEN', status: 403 },
    });
  }
};

export const profileResolvers = {
  Query: {
    users: async (): Promise<UserConnection> => ({
      edges: [{ node: SEEDED_USER, cursor: SEEDED_CURSOR }],
      pageInfo: {
        startCursor: SEEDED_CURSOR,
        endCursor: SEEDED_CURSOR,
        hasNextPage: false,
        hasPreviousPage: false,
      },
      totalCount: 1,
    }),
    meUser: async (): Promise<User> => currentUser(),
  },
  Mutation: {
    updateUser: async (_: unknown, { input }: { input: UpdateUserInput }): Promise<UserPayload> => {
      rejectForeignUser(input.id);
      if (input.email != null) rejectInvalidEmail(input.email);
      assertCurrentPassword(input);
      requestEmailChange(input);
      return {
        user: { ...currentUser(), initials: input.initials ?? SEEDED_USER.initials },
        clientMutationId: input.clientMutationId ?? null,
      };
    },
    setPasswordUser: async (
      _: unknown,
      { input }: { input: SetPasswordUserInput }
    ): Promise<UserPayload> => {
      rejectForeignUser(input.id);
      if (input.newPassword.trim() === '') {
        rejectFieldViolation('newPassword', 'This value should not be blank.');
      }
      if (accountHasPassword()) refuse('Password is already set', 'PASSWORD_ALREADY_SET', 409);
      assertStepUp(input.twoFactorCode);
      recordPasswordSet();
      return { user: currentUser(), clientMutationId: input.clientMutationId ?? null };
    },
    resendEmailToUser: async (
      _: unknown,
      { input }: { input: ResendEmailToUserInput }
    ): Promise<UserPayload> => {
      rejectForeignUser(input.id);
      return {
        user: { ...currentUser(), confirmed: false },
        clientMutationId: input.clientMutationId ?? null,
      };
    },
    removeAvatarUser: async (
      _: unknown,
      { input }: { input: RemoveAvatarUserInput }
    ): Promise<UserPayload> => {
      rejectForeignUser(input.id);
      recordAvatarUrl(null);
      return { user: currentUser(), clientMutationId: input.clientMutationId ?? null };
    },
  },
};
