import { GraphQLError } from 'graphql';

export const SUDO_WINDOW_MS = 300_000;

interface ProfileAccount {
  signedInAt: number | null;
  hasPassword: boolean;
  pendingEmail: string | null;
  avatarUrl: string | null;
}

const account: ProfileAccount = {
  signedInAt: null,
  hasPassword: true,
  pendingEmail: null,
  avatarUrl: null,
};

export const refuse = (message: string, code: string, status: number): never => {
  throw new GraphQLError(message, { extensions: { code, status } });
};

export const recordSignIn = (hasPassword: boolean): void => {
  account.signedInAt = Date.now();
  account.hasPassword = hasPassword;
};

export const accountHasPassword = (): boolean => account.hasPassword;

export const pendingEmailOfAccount = (): string | null => account.pendingEmail;

export const recordPendingEmail = (email: string | null): void => {
  account.pendingEmail = email;
};

export const avatarUrlOfAccount = (): string | null => account.avatarUrl;

export const recordAvatarUrl = (avatarUrl: string | null): void => {
  account.avatarUrl = avatarUrl;
};

export const recordPasswordSet = (): void => {
  account.hasPassword = true;
};

const isRecentSignIn = (): boolean =>
  account.signedInAt !== null && Date.now() - account.signedInAt <= SUDO_WINDOW_MS;

export const assertRecentSignIn = (): void => {
  if (!isRecentSignIn()) refuse('Re-authentication required.', 'REAUTHENTICATION_REQUIRED', 403);
};

export const resetProfileAccount = (): void => {
  account.signedInAt = null;
  account.hasPassword = true;
  account.pendingEmail = null;
  account.avatarUrl = null;
};
