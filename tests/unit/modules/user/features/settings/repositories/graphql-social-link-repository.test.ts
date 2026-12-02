import 'reflect-metadata';

import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';

import {
  SocialIdentitiesDocument as LIST,
  UnlinkSocialIdentityUserDocument as UNLINK,
} from '@/api/generated/graphql';
import { GraphQLSocialLinkRepository } from '@/modules/user/features/settings/repositories';

interface FakeClient {
  readonly query: jest.Mock;
  readonly mutate: jest.Mock;
}

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const { signal } = new AbortController();
const listed = { socialIdentities: { edges: [{ node: { provider: 'google' } }] } };

const build = (): { repository: GraphQLSocialLinkRepository; client: FakeClient } => {
  const client: FakeClient = {
    query: jest.fn().mockResolvedValue({ data: listed }),
    mutate: jest.fn().mockResolvedValue({ data: { marker: true } }),
  };
  return {
    repository: new GraphQLSocialLinkRepository(
      client as unknown as ApolloClient<NormalizedCacheObject>
    ),
    client,
  };
};

describe('GraphQLSocialLinkRepository', () => {
  it('reads one page of identities past the cache and past query deduplication', async () => {
    const { repository, client } = build();

    await expect(repository.list(signal)).resolves.toEqual(listed);

    expect(client.query.mock.calls).toEqual([
      [
        {
          query: LIST,
          variables: { first: 10 },
          fetchPolicy: 'no-cache',
          context: { fetchOptions: { signal }, queryDeduplication: false },
        },
      ],
    ]);
  });

  it('unlinks with the provider and a fresh clientMutationId, past the cache', async () => {
    const { repository, client } = build();

    await expect(repository.unlink('twitter', signal)).resolves.toEqual({ marker: true });

    expect(client.mutate.mock.calls).toEqual([
      [
        {
          mutation: UNLINK,
          variables: {
            input: { provider: 'twitter', clientMutationId: expect.stringMatching(UUID_V4) },
          },
          fetchPolicy: 'no-cache',
          context: { fetchOptions: { signal } },
        },
      ],
    ]);
  });

  it('answers null when the client has no data', async () => {
    const { repository, client } = build();
    client.mutate.mockResolvedValue({});

    await expect(repository.unlink('twitter', signal)).resolves.toBeNull();
  });

  it('never reuses a clientMutationId', async () => {
    const { repository, client } = build();

    await repository.unlink('google', signal);
    await repository.unlink('google', signal);

    const [first, second] = client.mutate.mock.calls.map(
      ([options]) => options.variables.input.clientMutationId
    );
    expect(first).not.toBe(second);
  });
});
