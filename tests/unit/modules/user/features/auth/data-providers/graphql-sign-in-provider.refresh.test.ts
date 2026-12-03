import 'reflect-metadata';

import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import type { GraphQLSignInRepository } from '@auth/repositories';
import GraphQLSignInTransformer from '@auth/transformers/graphql-sign-in-transformer';
import { buildToken } from '@tests/builders';

const setUp = (): {
  provider: GraphQLSignInProvider;
  refresh: jest.Mock;
  transformer: GraphQLSignInTransformer;
  errors: UserServiceErrorTransformer;
} => {
  const refresh = jest.fn();
  const repository = { refresh } as unknown as GraphQLSignInRepository;
  const transformer = new GraphQLSignInTransformer();
  const errors = new UserServiceErrorTransformer(new FieldViolationParser());
  return {
    provider: new GraphQLSignInProvider(repository, transformer, errors),
    refresh,
    transformer,
    errors,
  };
};

describe('GraphQLSignInProvider.refresh', () => {
  it('hands the rotated payload to toRefreshResult and returns its result', async () => {
    const { provider, refresh, transformer } = setUp();
    const refreshToken = buildToken();
    const token = buildToken();
    const rotated = buildToken();
    const payload = { refreshTokenUser: { user: { accessToken: token, refreshToken: rotated } } };
    refresh.mockResolvedValue(payload);
    const toResult = jest.spyOn(transformer, 'toRefreshResult');

    const result = await provider.refresh(refreshToken);

    expect(refresh).toHaveBeenCalledWith(refreshToken);
    expect(toResult).toHaveBeenCalledWith(payload);
    expect(result).toEqual({ kind: 'refreshed', token, refreshToken: rotated });
  });

  it('normalises a thrown error and maps it through toRefreshFailure', async () => {
    const { provider, refresh, transformer, errors } = setUp();
    const thrown = new Error(buildToken());
    refresh.mockRejectedValue(thrown);
    const normalize = jest.spyOn(errors, 'normalize');
    const toFailure = jest.spyOn(transformer, 'toRefreshFailure');

    const result = await provider.refresh(buildToken());

    expect(normalize).toHaveBeenCalledWith(thrown);
    expect(toFailure).toHaveBeenCalledWith(normalize.mock.results[0]?.value);
    expect(result).toBe(toFailure.mock.results[0]?.value);
  });
});
