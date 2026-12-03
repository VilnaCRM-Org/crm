import { GraphQLError } from 'graphql';
import { v4 as uuidv4 } from 'uuid';

import type { SessionTokens } from './types';

const activeRefreshTokens = new Set<string>();

export const issueSessionTokens = (): SessionTokens => {
  const refreshToken = `mock-refresh-${uuidv4()}`;
  activeRefreshTokens.add(refreshToken);
  return { accessToken: `mock-access-${uuidv4()}`, refreshToken };
};

export const rotateSessionTokens = (refreshToken: string): SessionTokens => {
  if (!activeRefreshTokens.delete(refreshToken)) {
    throw new GraphQLError('Invalid refresh token.', {
      extensions: { code: 'UNAUTHORIZED', status: 401 },
    });
  }
  return issueSessionTokens();
};

export const resetSessionTokens = (): void => activeRefreshTokens.clear();
