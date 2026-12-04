import { GraphQLError } from 'graphql';

import { consumeEmailChangeToken } from './email-change-tokens';
import { recordPendingEmail, refuse } from './profile-account';
import { currentUser, SEEDED_USER_ID } from './profile-resolvers';
import { resetSessionTokens } from './session-tokens';
import type { EmailChangePayload, EmailTokenInput, UserPayload } from './types';
import { rejectFieldViolation, TAKEN_EMAIL_CODE } from './violations';

export const EMAIL_TOKEN_FIXTURES = {
  confirmEmail: 'confirm-email-demo-token',
  emailChangeConfirm: 'email-change-confirm-demo-token',
  emailChangeCancel: 'email-change-cancel-demo-token',
  emailChangeExpired: 'email-change-expired-demo-token',
  emailChangeTaken: 'email-change-taken-demo-token',
  rateLimited: 'rate-limited-demo-token',
} as const;

const rejectBlankOrThrottled = (token: string): void => {
  if (token.trim() === '') rejectFieldViolation('token', 'This value should not be blank.');
  if (token === EMAIL_TOKEN_FIXTURES.rateLimited) {
    throw new GraphQLError('Too Many Requests', {
      extensions: { code: 'TOO_MANY_REQUESTS', status: 429, http: { status: 429 } },
    });
  }
};

const emailChangePayload = (input: EmailTokenInput): EmailChangePayload => {
  recordPendingEmail(null);
  return { user: { id: SEEDED_USER_ID }, clientMutationId: input.clientMutationId ?? null };
};

const notFound = (): never =>
  refuse('Email change token not found', 'EMAIL_CHANGE_TOKEN_NOT_FOUND', 404);

const DISCARDED_CHANGES = new Map<string, [string, string, number]>([
  [
    EMAIL_TOKEN_FIXTURES.emailChangeExpired,
    ['Email change token has expired', 'EMAIL_CHANGE_TOKEN_EXPIRED', 400],
  ],
  [EMAIL_TOKEN_FIXTURES.emailChangeTaken, ['Email is already registered', TAKEN_EMAIL_CODE, 409]],
]);

const rejectDiscardedChange = (token: string): void => {
  const refusal = DISCARDED_CHANGES.get(token);
  if (refusal === undefined) return;
  recordPendingEmail(null);
  refuse(...refusal);
};

const confirmEmailChange = (input: EmailTokenInput): EmailChangePayload => {
  const { token } = input;
  rejectDiscardedChange(token);
  const issued = consumeEmailChangeToken(token, 'confirmation');
  if (!issued && token !== EMAIL_TOKEN_FIXTURES.emailChangeConfirm) notFound();
  resetSessionTokens();
  return emailChangePayload(input);
};

const cancelEmailChange = (input: EmailTokenInput): EmailChangePayload => {
  const issued = consumeEmailChangeToken(input.token, 'cancellation');
  if (!issued && input.token !== EMAIL_TOKEN_FIXTURES.emailChangeCancel) notFound();
  return emailChangePayload(input);
};

export const emailTokenResolvers = {
  Mutation: {
    confirmUser: async (
      _: unknown,
      { input }: { input: EmailTokenInput }
    ): Promise<UserPayload> => {
      rejectBlankOrThrottled(input.token);
      if (input.token !== EMAIL_TOKEN_FIXTURES.confirmEmail) {
        refuse('Token not found', 'CONFIRMATION_TOKEN_NOT_FOUND', 404);
      }
      return { user: currentUser(), clientMutationId: input.clientMutationId ?? null };
    },
    confirmEmailChangeUser: async (
      _: unknown,
      { input }: { input: EmailTokenInput }
    ): Promise<EmailChangePayload> => {
      rejectBlankOrThrottled(input.token);
      return confirmEmailChange(input);
    },
    cancelEmailChangeUser: async (
      _: unknown,
      { input }: { input: EmailTokenInput }
    ): Promise<EmailChangePayload> => {
      rejectBlankOrThrottled(input.token);
      return cancelEmailChange(input);
    },
  },
};
