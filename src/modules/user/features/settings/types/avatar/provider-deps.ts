import type * as Unseen from '@vilnacrm/platform-module/observability/unseen-failure-reporter';

import type GraphQLProfileRepository from '../../repositories';
import type { RestAvatarRepository } from '../../repositories';
import type { AvatarTransformer } from '../../transformers';
import type { SocialLinkSessionEnder } from '../social-link/session';

export interface AvatarProviderDeps {
  readonly rest: RestAvatarRepository;
  readonly profile: GraphQLProfileRepository;
  readonly transformer: AvatarTransformer;
  readonly session: SocialLinkSessionEnder;
  readonly unseenFailures: Unseen.default;
}
