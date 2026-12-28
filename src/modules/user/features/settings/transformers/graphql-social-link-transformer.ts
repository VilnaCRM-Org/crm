import type { ApolloError } from '@apollo/client';
import { inject, injectable } from 'tsyringe';

import type {
  SocialIdentitiesQuery,
  UnlinkSocialIdentityUserMutation,
} from '@/api/generated/graphql';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type {
  UserServiceFailure,
  UserServiceFailureReason,
} from '@/modules/user/types/user-service/user-service-failure';

import type {
  SocialLinkChangeOutcome,
  SocialLinkFailureKind,
  SocialLinkFailureOutcome,
  SocialLinksListedOutcome,
  SocialLinksReadFailedOutcome,
} from '../types/social-link/outcome';
import {
  SocialIdentitiesResultSchema,
  UnlinkSocialIdentityResultSchema,
} from '../utils/response-schemas';

const UNLINK_KINDS = new Map<string, SocialLinkFailureKind>([
  ['LAST_SIGN_IN_METHOD', 'last_method'],
  ['REAUTHENTICATION_REQUIRED', 'reauthenticate'],
  ['TWO_FACTOR_CODE_INVALID', 'two_factor'],
]);

const UNLINK_MESSAGE_KINDS = new Map<string, SocialLinkFailureKind>([
  ['FORBIDDEN Two-factor code required.', 'two_factor'],
]);

const REASON_KINDS = new Map<UserServiceFailureReason, SocialLinkFailureKind>([
  ['access_denied', 'forbidden'],
  ['network', 'unavailable'],
  ['server', 'unavailable'],
  ['rate_limited', 'unavailable'],
]);

const ALREADY_UNLINKED = 'SOCIAL_IDENTITY_NOT_FOUND';

const CHANGED: SocialLinkChangeOutcome = { kind: 'changed' };

const ABORTED: SocialLinkFailureOutcome = { kind: 'aborted' };

@injectable()
export default class GraphQLSocialLinkTransformer {
  constructor(
    @inject(AUTH_TOKENS.UserServiceErrorTransformer)
    private readonly errors: UserServiceErrorTransformer
  ) {}

  public toLinked(payload: SocialIdentitiesQuery): SocialLinksListedOutcome {
    return { kind: 'listed', linked: { items: SocialIdentitiesResultSchema.parse(payload) } };
  }

  public toListFailure({ reason }: UserServiceFailure): SocialLinksReadFailedOutcome {
    return {
      kind: 'failed',
      reason: reason === 'unauthenticated' ? 'session_ended' : 'unavailable',
    };
  }

  public toUnlinked(payload: UnlinkSocialIdentityUserMutation | null): SocialLinkChangeOutcome {
    const user = UnlinkSocialIdentityResultSchema.parse(payload)?.unlinkSocialIdentityUser?.user;
    return user?.success === true ? CHANGED : { kind: 'failed', reason: 'generic' };
  }

  public failure(caught: unknown, signal: AbortSignal): UserServiceFailure {
    return this.errors.normalize(caught, signal);
  }

  public toUnlinkFailure(error: unknown, { reason }: UserServiceFailure): SocialLinkChangeOutcome {
    if (reason === 'aborted') return ABORTED;
    const { graphQLErrors } = Object(error) as Partial<ApolloError>;
    const refusal = graphQLErrors?.[0];
    const code = String(refusal?.extensions?.code);
    if (code === ALREADY_UNLINKED) return CHANGED;
    const kind = UNLINK_KINDS.get(code) ?? UNLINK_MESSAGE_KINDS.get(`${code} ${refusal?.message}`);
    return this.refusalOf(kind, reason);
  }

  private refusalOf(
    kind: SocialLinkFailureKind | undefined,
    reason: UserServiceFailureReason
  ): SocialLinkFailureOutcome {
    if (kind === undefined && reason === 'unauthenticated') return ABORTED;
    return { kind: 'failed', reason: kind ?? REASON_KINDS.get(reason) ?? 'generic' };
  }
}
