import { rotateSessionTokens } from './session-tokens';
import { rejectBlank, twoFactorPayload } from './two-factor-resolvers';
import type { RefreshTokenInput, TwoFactorPayload } from './types';

export const sessionResolvers = {
  Mutation: {
    refreshTokenUser: async (
      _: unknown,
      { input }: { input: RefreshTokenInput }
    ): Promise<TwoFactorPayload> => {
      rejectBlank('refreshToken', input.refreshToken);
      return twoFactorPayload(rotateSessionTokens(input.refreshToken), input);
    },
  },
};
