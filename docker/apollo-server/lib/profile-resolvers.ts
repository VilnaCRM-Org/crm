import { GraphQLError } from 'graphql';

import type {
  ResendEmailToUserInput,
  UpdateUserInput,
  User,
  UserConnection,
  UserPayload,
} from './types';
import { twoFactorEnabledOfAccount } from './two-factor-resolvers';
import { isValidEmail, MAX_EMAIL_LENGTH, rejectFieldViolation } from './violations';

const SEEDED_USER: User = {
  id: '/api/users/0193a9e2-7c1d-7d8e-9f3a-5b6c7d8e9f01',
  email: 'olena.petrenko@example.com',
  initials: 'Олена Петренко',
  confirmed: true,
  twoFactorEnabled: false,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
};

const SEEDED_CURSOR = 'MA==';

const currentUser = (): User => ({ ...SEEDED_USER, twoFactorEnabled: twoFactorEnabledOfAccount() });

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
      const email = input.email ?? SEEDED_USER.email;
      if (email.length > MAX_EMAIL_LENGTH || !isValidEmail(email)) {
        rejectFieldViolation('email', 'This value is not a valid email address.');
      }
      return {
        user: {
          ...currentUser(),
          initials: input.initials ?? SEEDED_USER.initials,
          email,
          confirmed: email === SEEDED_USER.email,
        },
        clientMutationId: input.clientMutationId ?? null,
      };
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
  },
};
