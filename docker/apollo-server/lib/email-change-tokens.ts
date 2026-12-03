import { randomBytes } from 'node:crypto';

import type { EmailChangeTokens } from './types';

let issued: EmailChangeTokens | null = null;

const newToken = (): string => randomBytes(32).toString('hex');

export const issueEmailChangeTokens = (email: string): EmailChangeTokens => {
  issued = { confirmation: newToken(), cancellation: newToken() };
  console.info(
    `E-mail change requested for ${email}: /email-change/confirm?token=${issued.confirmation} ` +
      `or /email-change/cancel?token=${issued.cancellation}`
  );
  return issued;
};

export const consumeEmailChangeToken = (token: string, kind: keyof EmailChangeTokens): boolean => {
  if (issued === null || issued[kind] !== token) return false;
  issued = null;
  return true;
};

export const resetEmailChangeTokens = (): void => {
  issued = null;
};
