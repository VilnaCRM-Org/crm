import type * as Unseen from '@vilnacrm/platform-module/observability/unseen-failure-reporter';

import type { GraphQLSocialLinkRepository, RestSocialLinkRepository } from '../../repositories';
import type { GraphQLSocialLinkTransformer, SocialLinkStartTransformer } from '../../transformers';

import type { SocialLinkSessionEnder } from './session';

export interface SocialLinkProviderDeps {
  readonly repository: GraphQLSocialLinkRepository;
  readonly rest: RestSocialLinkRepository;
  readonly transformer: GraphQLSocialLinkTransformer;
  readonly starts: SocialLinkStartTransformer;
  readonly session: SocialLinkSessionEnder;
  readonly unseenFailures: Unseen.default;
}
