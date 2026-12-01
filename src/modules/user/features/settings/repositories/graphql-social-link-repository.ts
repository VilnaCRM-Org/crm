import type { ApolloClient, NormalizedCacheObject } from '@apollo/client';
import { inject, injectable } from 'tsyringe';
import { v4 as uuidv4 } from 'uuid';

import type {
  SocialIdentitiesQuery,
  UnlinkSocialIdentityUserMutation,
} from '@/api/generated/graphql';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SocialLinkProviderId } from '@/modules/user/types/social-link/social-link-callback';

import SOCIAL_IDENTITIES from './social-identities-query';
import UNLINK_SOCIAL_IDENTITY_USER from './unlink-social-identity-user-mutation';

const PAGE_SIZE = 10;

@injectable()
export default class GraphQLSocialLinkRepository {
  constructor(
    @inject(AUTH_TOKENS.ApolloClient)
    private readonly apolloClient: ApolloClient<NormalizedCacheObject>
  ) {}

  public async list(signal: AbortSignal): Promise<SocialIdentitiesQuery> {
    const { data } = await this.apolloClient.query({
      query: SOCIAL_IDENTITIES,
      variables: { first: PAGE_SIZE },
      fetchPolicy: 'no-cache',
      context: { fetchOptions: { signal }, queryDeduplication: false },
    });
    return data;
  }

  public async unlink(
    provider: SocialLinkProviderId,
    signal: AbortSignal
  ): Promise<UnlinkSocialIdentityUserMutation | null> {
    const { data } = await this.apolloClient.mutate({
      mutation: UNLINK_SOCIAL_IDENTITY_USER,
      variables: { input: { provider, clientMutationId: uuidv4() } },
      fetchPolicy: 'no-cache',
      context: { fetchOptions: { signal } },
    });
    return data ?? null;
  }
}
