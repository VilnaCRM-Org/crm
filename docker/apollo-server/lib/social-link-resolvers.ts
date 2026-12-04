import { GraphQLError } from 'graphql';

const PROVIDERS = ['google', 'github', 'facebook', 'twitter'] as const;
type SocialProvider = (typeof PROVIDERS)[number];

const isSocialProvider = (value: string): value is SocialProvider =>
  (PROVIDERS as readonly string[]).includes(value);

// Local stand-in for the user-service v2.9.0 linked-identity operations, socialIdentities and
// unlinkSocialIdentityUser. A link starts and finishes over REST upstream, so the mock only lists
// and unlinks. The mock user always has a password, so it never refuses the last sign-in method.

interface UnlinkInput {
  clientMutationId?: string | null;
  provider: string;
  twoFactorCode?: string | null;
}

interface UnlinkPayload {
  user: { id: string; success: boolean };
  clientMutationId: string | null;
}

interface SocialIdentityNode {
  id: string;
  _id: string;
  provider: SocialProvider;
  createdAt: string;
  lastUsedAt: string;
}

interface SocialIdentityConnection {
  edges: { node: SocialIdentityNode; cursor: string }[];
  pageInfo: {
    endCursor: string | null;
    startCursor: string | null;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  totalCount: number;
}

const linkedProviders = new Map<SocialProvider, string>();

const identityId = (provider: SocialProvider): string => `/api/social_identities/${provider}`;

const linkedProviderOf = ({ provider }: UnlinkInput): SocialProvider => {
  const name = provider.trim().toLowerCase();
  if (isSocialProvider(name) && linkedProviders.has(name)) return name;
  throw new GraphQLError('Social identity not found.', {
    extensions: { code: 'SOCIAL_IDENTITY_NOT_FOUND', status: 404 },
  });
};

const nodeOf = ([provider, linkedAt]: [SocialProvider, string]): SocialIdentityNode => ({
  id: identityId(provider),
  _id: provider,
  provider,
  createdAt: linkedAt,
  lastUsedAt: linkedAt,
});

export const socialLinkResolvers = {
  Query: {
    socialIdentities: async (): Promise<SocialIdentityConnection> => {
      const edges = [...linkedProviders].map((entry) => ({
        node: nodeOf(entry),
        cursor: entry[0],
      }));
      return {
        edges,
        pageInfo: {
          endCursor: edges.at(-1)?.cursor ?? null,
          startCursor: edges[0]?.cursor ?? null,
          hasNextPage: false,
          hasPreviousPage: false,
        },
        totalCount: edges.length,
      };
    },
  },
  Mutation: {
    unlinkSocialIdentityUser: async (
      _: unknown,
      { input }: { input: UnlinkInput }
    ): Promise<UnlinkPayload> => {
      const provider = linkedProviderOf(input);
      linkedProviders.delete(provider);
      return {
        user: { id: identityId(provider), success: true },
        clientMutationId: input.clientMutationId ?? null,
      };
    },
  },
};

export const linkSocialIdentity = (provider: SocialProvider, linkedAt: string): void => {
  linkedProviders.set(provider, linkedAt);
};

export const clearSocialLinks = (): void => {
  linkedProviders.clear();
};
