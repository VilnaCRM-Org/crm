import { ApolloServer } from '@apollo/server';

import { buildClientMutationId, buildTotpCode } from '@tests/builders';

import { formatError } from '../../docker/apollo-server/lib/format-error';
import { resolvers } from '../../docker/apollo-server/lib/resolvers';
import {
  clearSocialLinks,
  linkSocialIdentity,
} from '../../docker/apollo-server/lib/social-link-resolvers';

import {
  assertSingleResponse,
  PASSWORD_RESET_SDL,
  PINNED_SDL_FIXTURE,
  PROFILE_SDL_FIXTURE,
  SOCIAL_SDL,
  type SingleBody,
} from './mock-schema-fixtures';
import { TWO_FACTOR_SDL_FIXTURES } from './two-factor-fixtures';

const LIST = `
  query SocialIdentities($first: Int) {
    socialIdentities(first: $first) {
      edges { node { id _id provider createdAt lastUsedAt } cursor }
      pageInfo { endCursor startCursor hasNextPage hasPreviousPage }
      totalCount
    }
  }
`;

const UNLINK = `
  mutation UnlinkSocialIdentityUser($input: unlinkSocialIdentityUserInput!) {
    unlinkSocialIdentityUser(input: $input) { user { id success } clientMutationId }
  }
`;

const LINKED_AT = '2026-12-01T10:00:00+00:00';
const LATER = '2026-12-01T10:05:00+00:00';

type Result = SingleBody['singleResult'];

describe('social identities on the mock', () => {
  let server: ApolloServer;

  const execute = async (query: string, variables: Record<string, unknown>): Promise<Result> => {
    const response = await server.executeOperation({ query, variables });
    assertSingleResponse(response.body);
    return response.body.singleResult;
  };

  const providers = async (): Promise<unknown> => {
    const { data } = await execute(LIST, { first: 10 });
    const { edges } = data?.socialIdentities as { edges: { node: { provider: string } }[] };
    return edges.map(({ node }) => node.provider);
  };

  const expectNotFound = async (provider: string): Promise<void> => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const { data, errors } = await execute(UNLINK, { input: { provider } });

    expect(data?.unlinkSocialIdentityUser).toBeNull();
    expect(errors).toHaveLength(1);
    expect(errors?.[0]?.message).toBe('Social identity not found.');
    expect(errors?.[0]?.extensions).toEqual({ code: 'SOCIAL_IDENTITY_NOT_FOUND', status: 404 });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      'GraphQL Error:',
      expect.objectContaining({ message: 'Social identity not found.' })
    );
  };

  beforeEach(async () => {
    clearSocialLinks();
    server = new ApolloServer({
      typeDefs: [
        PINNED_SDL_FIXTURE,
        PROFILE_SDL_FIXTURE,
        PASSWORD_RESET_SDL,
        ...TWO_FACTOR_SDL_FIXTURES,
        ...SOCIAL_SDL,
      ],
      resolvers,
      formatError,
    });
    await server.start();
  });

  afterEach(async () => {
    await server.stop();
    clearSocialLinks();
    jest.restoreAllMocks();
  });

  it('starts with an empty connection', async () => {
    const result = await execute(LIST, { first: 10 });

    expect(result.errors).toBeUndefined();
    expect(result.data?.socialIdentities).toEqual({
      edges: [],
      pageInfo: { endCursor: null, startCursor: null, hasNextPage: false, hasPreviousPage: false },
      totalCount: 0,
    });
  });

  it('lists linked providers in link order with their read model', async () => {
    linkSocialIdentity('github', LINKED_AT);
    linkSocialIdentity('google', LATER);

    const result = await execute(LIST, { first: 10 });

    expect(result.errors).toBeUndefined();
    expect(result.data?.socialIdentities).toEqual({
      edges: [
        {
          node: {
            id: '/api/social_identities/github',
            _id: 'github',
            provider: 'github',
            createdAt: LINKED_AT,
            lastUsedAt: LINKED_AT,
          },
          cursor: 'github',
        },
        {
          node: {
            id: '/api/social_identities/google',
            _id: 'google',
            provider: 'google',
            createdAt: LATER,
            lastUsedAt: LATER,
          },
          cursor: 'google',
        },
      ],
      pageInfo: {
        endCursor: 'google',
        startCursor: 'github',
        hasNextPage: false,
        hasPreviousPage: false,
      },
      totalCount: 2,
    });
  });

  it('unlinks a linked provider and echoes the client mutation id', async () => {
    const clientMutationId = buildClientMutationId();
    linkSocialIdentity('github', LINKED_AT);
    linkSocialIdentity('facebook', LINKED_AT);

    const result = await execute(UNLINK, { input: { provider: 'github', clientMutationId } });

    expect(result.errors).toBeUndefined();
    expect(result.data?.unlinkSocialIdentityUser).toEqual({
      user: { id: '/api/social_identities/github', success: true },
      clientMutationId,
    });
    expect(await providers()).toEqual(['facebook']);
  });

  it('answers a missing client mutation id with null', async () => {
    linkSocialIdentity('twitter', LINKED_AT);

    const result = await execute(UNLINK, { input: { provider: 'twitter' } });

    expect(result.data?.unlinkSocialIdentityUser).toEqual({
      user: { id: '/api/social_identities/twitter', success: true },
      clientMutationId: null,
    });
  });

  it('trims and lowercases the provider name like user-service does', async () => {
    linkSocialIdentity('google', LINKED_AT);

    const result = await execute(UNLINK, { input: { provider: '  Google ' } });

    expect(result.errors).toBeUndefined();
    expect(await providers()).toEqual([]);
  });

  it('accepts and ignores a two-factor code on an account without 2FA', async () => {
    linkSocialIdentity('github', LINKED_AT);

    const result = await execute(UNLINK, {
      input: { provider: 'github', twoFactorCode: buildTotpCode() },
    });

    expect(result.errors).toBeUndefined();
    expect(await providers()).toEqual([]);
  });

  it('refuses a provider that is not linked and keeps the others', async () => {
    linkSocialIdentity('google', LINKED_AT);

    await expectNotFound('github');

    expect(await providers()).toEqual(['google']);
  });

  it('refuses a provider it does not know', async () => {
    await expectNotFound('myspace');
  });

  it('refuses a second unlink of the same provider', async () => {
    linkSocialIdentity('facebook', LINKED_AT);
    await execute(UNLINK, { input: { provider: 'facebook' } });

    await expectNotFound('facebook');
  });

  it('re-links a provider with its new link time', async () => {
    linkSocialIdentity('github', LINKED_AT);
    linkSocialIdentity('github', LATER);

    const { data } = await execute(LIST, { first: 10 });

    expect(data?.socialIdentities).toMatchObject({
      edges: [{ node: { provider: 'github', createdAt: LATER, lastUsedAt: LATER } }],
      totalCount: 1,
    });
  });
});
