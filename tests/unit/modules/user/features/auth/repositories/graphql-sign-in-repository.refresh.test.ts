import 'reflect-metadata';

import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import type { FieldNode, OperationDefinitionNode } from 'graphql';

import { RefreshTokenUserDocument } from '@/api/generated/graphql';
import { GraphQLSignInRepository } from '@auth/repositories';
import { buildToken } from '@tests/builders';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const fieldsOf = (selections: readonly unknown[] | undefined): FieldNode[] =>
  (selections ?? []) as FieldNode[];

const operationOf = (): OperationDefinitionNode | undefined =>
  (RefreshTokenUserDocument.definitions as OperationDefinitionNode[])[0];

const userSelection = (): string[] => {
  const [root] = fieldsOf(operationOf()?.selectionSet.selections);
  const user = fieldsOf(root?.selectionSet?.selections).find(
    (field) => field.name.value === 'user'
  );
  return fieldsOf(user?.selectionSet?.selections).map((field) => field.name.value);
};

const setUp = (): { repository: GraphQLSignInRepository; mutate: jest.Mock } => {
  const mutate = jest.fn();
  const client = { mutate } as unknown as ApolloClient<NormalizedCacheObject>;
  return { repository: new GraphQLSignInRepository(client), mutate };
};

describe('RefreshTokenUser document', () => {
  it('is a mutation named RefreshTokenUser selecting only the two tokens', () => {
    expect(operationOf()?.operation).toBe('mutation');
    expect(operationOf()?.name?.value).toBe('RefreshTokenUser');
    expect(userSelection()).toEqual(['accessToken', 'refreshToken']);
  });
});

describe('GraphQLSignInRepository.refresh', () => {
  it('sends the refresh token with a fresh v4 clientMutationId and no cache', async () => {
    const { repository, mutate } = setUp();
    const refreshToken = buildToken();
    mutate.mockResolvedValue({ data: null });

    await repository.refresh(refreshToken);
    await repository.refresh(refreshToken);

    expect(mutate).toHaveBeenCalledTimes(2);
    const [[first], [second]] = mutate.mock.calls;
    expect(first).toEqual({
      mutation: RefreshTokenUserDocument,
      variables: { input: { refreshToken, clientMutationId: expect.stringMatching(UUID_V4) } },
      fetchPolicy: 'no-cache',
    });
    expect(second.variables.input.clientMutationId).not.toBe(
      first.variables.input.clientMutationId
    );
  });

  it('returns the generated mutation data unchanged', async () => {
    const { repository, mutate } = setUp();
    const data = {
      refreshTokenUser: { user: { accessToken: buildToken(), refreshToken: buildToken() } },
    };
    mutate.mockResolvedValue({ data });

    await expect(repository.refresh(buildToken())).resolves.toBe(data);
  });

  it.each([[null], [undefined]])('returns null when Apollo resolves data %p', async (data) => {
    const { repository, mutate } = setUp();
    mutate.mockResolvedValue({ data });

    await expect(repository.refresh(buildToken())).resolves.toBeNull();
  });

  it('rethrows the Apollo error unchanged', async () => {
    const { repository, mutate } = setUp();
    const failure = new Error(buildToken());
    mutate.mockRejectedValue(failure);

    await expect(repository.refresh(buildToken())).rejects.toBe(failure);
  });
});
