import type { DependencyContainer } from 'tsyringe';

import type { ModuleRegistrar } from '@/config/types/module-registrar';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileProvider, {
  SocialLinkProvider,
  TwoFactorSettingsProvider,
} from '@/modules/user/features/settings/data-providers';
import GraphQLProfileRepository, {
  GraphQLSocialLinkRepository,
  GraphQLTwoFactorSettingsRepository,
  RestSocialLinkRepository,
} from '@/modules/user/features/settings/repositories';
import GraphQLProfileTransformer, {
  GraphQLSocialLinkTransformer,
  GraphQLTwoFactorSettingsTransformer,
  SocialLinkStartTransformer,
} from '@/modules/user/features/settings/transformers';
import type {
  SocialLinkProviderDeps,
  SocialLinkSessionEnder,
} from '@/modules/user/features/settings/types/social-link';
import OBSERVABILITY_TOKENS from '@/services/observability/tokens';
import type UnseenFailureReporter from '@/services/observability/unseen-failure-reporter';
import UserServiceApiUrl from '@/utils/user-service-api-url';

class UserSettingsRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    this.registerSocialLink(container);
    container.registerSingleton(AUTH_TOKENS.GraphQLProfileRepository, GraphQLProfileRepository);
    container.registerSingleton(AUTH_TOKENS.GraphQLProfileTransformer, GraphQLProfileTransformer);
    container.registerSingleton(AUTH_TOKENS.ProfileProvider, ProfileProvider);
    container.registerSingleton(
      AUTH_TOKENS.GraphQLTwoFactorSettingsRepository,
      GraphQLTwoFactorSettingsRepository
    );
    container.registerSingleton(
      AUTH_TOKENS.GraphQLTwoFactorSettingsTransformer,
      GraphQLTwoFactorSettingsTransformer
    );
    container.registerSingleton(AUTH_TOKENS.TwoFactorSettingsProvider, TwoFactorSettingsProvider);
  }

  private registerSocialLink(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.UserServiceApiUrl, UserServiceApiUrl);
    container.registerSingleton(
      AUTH_TOKENS.GraphQLSocialLinkRepository,
      GraphQLSocialLinkRepository
    );
    container.registerSingleton(AUTH_TOKENS.RestSocialLinkRepository, RestSocialLinkRepository);
    container.registerSingleton(
      AUTH_TOKENS.GraphQLSocialLinkTransformer,
      GraphQLSocialLinkTransformer
    );
    container.registerSingleton(AUTH_TOKENS.SocialLinkStartTransformer, SocialLinkStartTransformer);
    container.register<SocialLinkProviderDeps>(AUTH_TOKENS.SocialLinkProviderDeps, {
      useFactory: (c) => this.socialLinkDeps(c),
    });
    container.registerSingleton(AUTH_TOKENS.SocialLinkProvider, SocialLinkProvider);
  }

  private socialLinkDeps(c: DependencyContainer): SocialLinkProviderDeps {
    return {
      repository: c.resolve<GraphQLSocialLinkRepository>(AUTH_TOKENS.GraphQLSocialLinkRepository),
      rest: c.resolve<RestSocialLinkRepository>(AUTH_TOKENS.RestSocialLinkRepository),
      transformer: c.resolve<GraphQLSocialLinkTransformer>(
        AUTH_TOKENS.GraphQLSocialLinkTransformer
      ),
      starts: c.resolve<SocialLinkStartTransformer>(AUTH_TOKENS.SocialLinkStartTransformer),
      session: c.resolve<SocialLinkSessionEnder>(AUTH_TOKENS.SessionLinkFactory),
      unseenFailures: c.resolve<UnseenFailureReporter>(OBSERVABILITY_TOKENS.UnseenFailureReporter),
    };
  }
}

const userSettingsRegistrar = new UserSettingsRegistrar();

export default userSettingsRegistrar;
