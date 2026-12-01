import type UnseenFailureReporter from '@/services/observability/unseen-failure-reporter';

import type { GraphQLSocialLinkRepository, RestSocialLinkRepository } from '../../repositories';
import type { GraphQLSocialLinkTransformer, SocialLinkStartTransformer } from '../../transformers';

export interface SocialLinkProviderDeps {
  readonly repository: GraphQLSocialLinkRepository;
  readonly rest: RestSocialLinkRepository;
  readonly transformer: GraphQLSocialLinkTransformer;
  readonly starts: SocialLinkStartTransformer;
  readonly unseenFailures: UnseenFailureReporter;
}
