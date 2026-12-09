import type { DependencyContainer } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileProvider, {
  AvatarProvider,
  SocialLinkProvider,
  TwoFactorSettingsProvider,
} from '@/modules/user/features/settings/data-providers';
import GraphQLProfileRepository, {
  GraphQLSocialLinkRepository,
  GraphQLTwoFactorSettingsRepository,
  RestAvatarRepository,
  RestSocialLinkRepository,
} from '@/modules/user/features/settings/repositories';
import GraphQLProfileTransformer, {
  AvatarTransformer,
  GraphQLSocialLinkTransformer,
  GraphQLTwoFactorSettingsTransformer,
  ProfileFailureTransformer,
  SocialLinkStartTransformer,
} from '@/modules/user/features/settings/transformers';
import type {
  SocialLinkProviderDeps,
  SocialLinkSessionEnder,
} from '@/modules/user/features/settings/types/social-link';
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import type { ModuleRegistrar } from '@vilnacrm/crm-platform/di/types';
import OBSERVABILITY_TOKENS from '@vilnacrm/crm-platform/observability/tokens';
import type * as UnseenFailure from '@vilnacrm/crm-platform/observability/unseen-failure-reporter';

import type { AvatarProviderDeps } from './types/avatar/provider-deps';

class UserSettingsRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    this.registerSocialLink(container);
    container.registerSingleton(AUTH_TOKENS.GraphQLProfileRepository, GraphQLProfileRepository);
    container.registerSingleton(AUTH_TOKENS.ProfileFailureTransformer, ProfileFailureTransformer);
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
    this.registerAvatar(container);
  }

  private registerAvatar(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.RestAvatarRepository, RestAvatarRepository);
    container.registerSingleton(AUTH_TOKENS.AvatarTransformer, AvatarTransformer);
    container.register<AvatarProviderDeps>(AUTH_TOKENS.AvatarProviderDeps, {
      useFactory: (c) => ({
        rest: c.resolve<RestAvatarRepository>(AUTH_TOKENS.RestAvatarRepository),
        profile: c.resolve<GraphQLProfileRepository>(AUTH_TOKENS.GraphQLProfileRepository),
        transformer: c.resolve<AvatarTransformer>(AUTH_TOKENS.AvatarTransformer),
        session: c.resolve<SocialLinkSessionEnder>(AUTH_TOKENS.SessionTokenProvider),
        unseenFailures: c.resolve<UnseenFailure.default>(
          OBSERVABILITY_TOKENS.UnseenFailureReporter
        ),
      }),
    });
    container.registerSingleton(AUTH_TOKENS.AvatarProvider, AvatarProvider);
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
      session: c.resolve<SocialLinkSessionEnder>(AUTH_TOKENS.SessionTokenProvider),
      unseenFailures: c.resolve<UnseenFailure.default>(OBSERVABILITY_TOKENS.UnseenFailureReporter),
    };
  }
}

const userSettingsRegistrar = new UserSettingsRegistrar();

export default userSettingsRegistrar;
