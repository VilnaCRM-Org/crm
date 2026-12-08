import type * as UnseenFailure from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';

import type { GraphQLSocialLinkRepository, RestSocialLinkRepository } from '../../repositories';
import type { GraphQLSocialLinkTransformer, SocialLinkStartTransformer } from '../../transformers';

import type { SocialLinkSessionEnder } from './session';

export interface SocialLinkProviderDeps {
  readonly repository: GraphQLSocialLinkRepository;
  readonly rest: RestSocialLinkRepository;
  readonly transformer: GraphQLSocialLinkTransformer;
  readonly starts: SocialLinkStartTransformer;
  readonly session: SocialLinkSessionEnder;
  readonly unseenFailures: UnseenFailure.default;
}
