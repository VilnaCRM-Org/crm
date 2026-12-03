import 'reflect-metadata';

import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';

import {
  CancelEmailChangeUserDocument,
  ConfirmEmailChangeUserDocument,
  ConfirmUserDocument,
} from '@/api/generated/graphql';
import type UnseenFailureReporter from '@/services/observability/unseen-failure-reporter';
import { GraphQLEmailTokenRepository } from '@auth/repositories';
import { buildEmailToken } from '@tests/builders';

const UUID_V4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

const setUp = (
  mutate: jest.Mock = jest.fn().mockResolvedValue({ data: {} })
): { repository: GraphQLEmailTokenRepository; mutate: jest.Mock; report: jest.Mock } => {
  const report = jest.fn();
  const client = { mutate } as unknown as ApolloClient<NormalizedCacheObject>;
  const unseen = { report } as unknown as UnseenFailureReporter;
  return { repository: new GraphQLEmailTokenRepository(client, unseen), mutate, report };
};

describe('GraphQLEmailTokenRepository', () => {
  it.each([
    ['confirm_email', ConfirmUserDocument],
    ['confirm_email_change', ConfirmEmailChangeUserDocument],
    ['cancel_email_change', CancelEmailChangeUserDocument],
  ] as const)('sends %s as its own uncached mutation with the token', async (action, document) => {
    const { repository, mutate, report } = setUp();
    const token = buildEmailToken();

    await expect(repository.redeem(action, token)).resolves.toBeUndefined();

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({
      mutation: document,
      variables: { input: { token, clientMutationId: expect.stringMatching(UUID_V4) } },
      fetchPolicy: 'no-cache',
    });
    expect(report).not.toHaveBeenCalled();
  });

  it('gives every redemption its own clientMutationId', async () => {
    const { repository, mutate } = setUp();
    const token = buildEmailToken();

    await repository.redeem('confirm_email', token);
    await repository.redeem('confirm_email', token);

    const ids = mutate.mock.calls.map(
      ([options]: [{ variables: { input: { clientMutationId: string } } }]) =>
        options.variables.input.clientMutationId
    );
    expect(new Set(ids).size).toBe(2);
  });

  it('hands a rejection to the unseen-failure reporter, then rethrows it', async () => {
    const caught = new Error('offline');
    const { repository, report } = setUp(jest.fn().mockRejectedValue(caught));

    await expect(repository.redeem('confirm_email_change', buildEmailToken())).rejects.toBe(caught);
    expect(report).toHaveBeenCalledWith(caught, {
      source: 'auth:email-token',
      stage: 'confirm_email_change',
    });
  });
});
