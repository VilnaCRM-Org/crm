import 'reflect-metadata';

import type { RefreshTokenUserMutation } from '@/api/generated/graphql';
import type {
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';
import GraphQLSignInTransformer from '@auth/transformers/graphql-sign-in-transformer';
import { buildToken } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { SessionRefreshKind } from '@vilnacrm/platform-module/session/types';

const failure = (reason: UserServiceFailureReason): UserServiceFailure => ({
  reason,
  status: null,
  violations: { items: [], complete: true },
});

const wire = (value: unknown): RefreshTokenUserMutation => JSON.parse(JSON.stringify(value));

const rotated = (user: unknown): RefreshTokenUserMutation => wire({ refreshTokenUser: { user } });

const loadTransformer = async (): Promise<GraphQLSignInTransformer> => {
  const Transformer = await loadIsolated(
    async () => (await import('@auth/transformers/graphql-sign-in-transformer')).default
  );
  return new Transformer();
};

const KIND_BY_REASON: ReadonlyArray<readonly [UserServiceFailureReason, SessionRefreshKind]> = [
  ['network', 'transient'],
  ['server', 'transient'],
  ['rate_limited', 'transient'],
  ['aborted', 'transient'],
  ['unauthenticated', 'refused'],
  ['violation', 'refused'],
  ['unknown', 'refused'],
  ['access_denied', 'refused'],
  ['locked', 'refused'],
];

describe('GraphQLSignInTransformer.toRefreshResult', () => {
  it('turns a rotated pair into a refreshed outcome', async () => {
    const transformer = await loadTransformer();
    const token = buildToken();
    const refreshToken = buildToken();

    expect(transformer.toRefreshResult(rotated({ accessToken: token, refreshToken }))).toEqual({
      kind: 'refreshed',
      token,
      refreshToken,
    });
  });

  it.each<[string, RefreshTokenUserMutation | null]>([
    ['no payload', null],
    ['no refresh result', wire({ refreshTokenUser: null })],
    ['no user', rotated(null)],
    ['no access token', rotated({ accessToken: null, refreshToken: buildToken() })],
    ['no refresh token', rotated({ accessToken: buildToken(), refreshToken: null })],
    ['an empty access token', rotated({ accessToken: '', refreshToken: buildToken() })],
    ['an empty refresh token', rotated({ accessToken: buildToken(), refreshToken: '' })],
    ['a numeric refresh token', rotated({ accessToken: buildToken(), refreshToken: 42 })],
    ['a string payload', wire('payload')],
  ])('refuses %s, since the old refresh token is spent either way', async (_label, payload) => {
    const transformer = await loadTransformer();

    expect(transformer.toRefreshResult(payload)).toEqual({ kind: 'refused' });
  });
});

describe('GraphQLSignInTransformer.toRefreshFailure', () => {
  it.each(KIND_BY_REASON)('classifies a %s failure as %s', async (reason, kind) => {
    const transformer = await loadTransformer();

    expect(transformer.toRefreshFailure(failure(reason))).toEqual({ kind });
  });

  it('classifies with the static table as well', () => {
    const transformer = new GraphQLSignInTransformer();

    expect(KIND_BY_REASON.map(([reason]) => transformer.toRefreshFailure(failure(reason)))).toEqual(
      KIND_BY_REASON.map(([, kind]) => ({ kind }))
    );
  });
});
