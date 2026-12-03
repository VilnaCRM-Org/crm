import { GraphQLError } from 'graphql';
import { v4 as uuidv4 } from 'uuid';

import { emailTokenResolvers } from './email-token-resolvers';
import { profileResolvers } from './profile-resolvers';
import { sessionResolvers } from './session-resolvers';
import { socialLinkResolvers } from './social-link-resolvers';
import { socialSignInResolvers } from './social-sign-in-resolvers';
import {
  issueResetToken,
  redeemResetToken,
  resetMailConfig,
  revokeResetToken,
  sendResetMail,
} from './password-reset-mail';
import {
  ConfirmPasswordResetInput,
  CreateUserInput,
  PasswordResetPayload,
  RequestPasswordResetInput,
  User,
} from './types';
import { twoFactorResolvers } from './two-factor-resolvers';
import {
  isValidEmail,
  MAX_EMAIL_LENGTH,
  rejectFieldViolation,
  TAKEN_EMAIL_CODE,
} from './violations';

const validateCreateUserInput = (input: CreateUserInput): void => {
  if (!input.email || !isValidEmail(input.email)) {
    rejectFieldViolation('email', 'This value is not a valid email address.');
  }

  if (!input.initials || input.initials.length < 2) {
    rejectFieldViolation('initials', 'This value is too short.');
  }
};

const PASSWORD_REGEX = /^(?=.*[0-9])(?=.*[A-Z]).{8,64}$/u;
const MAX_TOKEN_LENGTH = 255;

const passwordResetPayload = (clientMutationId?: string | null): PasswordResetPayload => ({
  user: null,
  clientMutationId: clientMutationId ?? null,
});

const users = new Map<string, User>();

const DEMO_EMAIL = 'demo@vilnacrm.com';

const mailResetLink = async (email: string): Promise<void> => {
  const config = resetMailConfig();
  if (config === null) return;
  if (email !== DEMO_EMAIL && !users.has(email)) {
    console.info('No user for the requested address; no password reset e-mail sent.');
    return;
  }
  const token = issueResetToken(email);
  try {
    await sendResetMail(config, email, token);
  } catch (error) {
    revokeResetToken(token);
    console.error('Failed to send the password reset e-mail:', error);
  }
};

export function clearUsers(): void {
  users.clear();
}

export const resolvers = {
  Query: { ...profileResolvers.Query, ...socialLinkResolvers.Query },
  Mutation: {
    createUser: async (
      _: unknown,
      { input }: { input: CreateUserInput }
    ): Promise<{ user: User; clientMutationId: string }> => {
      validateCreateUserInput(input);
      if (users.has(input.email)) {
        rejectFieldViolation('email', 'This email address is already registered', TAKEN_EMAIL_CODE);
      }

      try {
        const newUser: User = {
          id: uuidv4(),
          confirmed: true,
          email: input.email,
          initials: input.initials,
          twoFactorEnabled: false,
          hasPassword: true,
          pendingEmail: null,
          avatarUrl: null,
        };
        users.set(newUser.email, newUser);
        return { user: newUser, clientMutationId: input.clientMutationId };
      } catch (error) {
        console.error('Failed to create user:', error);
        throw new GraphQLError('Internal Server Error: Failed to create user', {
          extensions: {
            code: 'INTERNAL_SERVER_ERROR',
            http: { status: 500, headers: { 'x-error-type': 'server-error' } },
          },
        });
      }
    },
    requestPasswordResetUser: async (
      _: unknown,
      { input }: { input: RequestPasswordResetInput }
    ): Promise<PasswordResetPayload> => {
      if (input.email.length > MAX_EMAIL_LENGTH || !isValidEmail(input.email)) {
        rejectFieldViolation('email', 'This value is not a valid email address.');
      }
      await mailResetLink(input.email);
      return passwordResetPayload(input.clientMutationId);
    },
    confirmPasswordResetUser: async (
      _: unknown,
      { input }: { input: ConfirmPasswordResetInput }
    ): Promise<PasswordResetPayload> => {
      if (input.token.trim().length === 0 || input.token.length > MAX_TOKEN_LENGTH) {
        rejectFieldViolation(
          'token',
          'This value should not be blank or longer than 255 characters.'
        );
      }
      if (!PASSWORD_REGEX.test(input.newPassword)) {
        rejectFieldViolation(
          'newPassword',
          'Password must be 8 to 64 characters long and contain a number and an uppercase letter.'
        );
      }
      if (resetMailConfig() !== null) redeemResetToken(input.token);
      return passwordResetPayload(input.clientMutationId);
    },
    ...profileResolvers.Mutation,
    ...emailTokenResolvers.Mutation,
    ...twoFactorResolvers.Mutation,
    ...sessionResolvers.Mutation,
    ...socialSignInResolvers.Mutation,
    ...socialLinkResolvers.Mutation,
  },
};
