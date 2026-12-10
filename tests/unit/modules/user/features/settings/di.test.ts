import 'reflect-metadata';
import { container } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileProvider, {
  AvatarProvider,
  SocialLinkProvider,
  TwoFactorSettingsProvider,
} from '@/modules/user/features/settings/data-providers';
import userSettingsRegistrar from '@/modules/user/features/settings/di';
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
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import RUNTIME_TOKENS from '@vilnacrm/platform-module/runtime-config/tokens';

describe('user settings registrar', () => {
  it('registers the profile, two-factor settings and social link layers as singletons', () => {
    const child = container.createChildContainer();
    const registerSingleton = jest.spyOn(child, 'registerSingleton');

    userSettingsRegistrar.register(child);

    expect(registerSingleton.mock.calls).toEqual([
      [AUTH_TOKENS.UserServiceApiUrl, UserServiceApiUrl],
      [AUTH_TOKENS.GraphQLSocialLinkRepository, GraphQLSocialLinkRepository],
      [AUTH_TOKENS.RestSocialLinkRepository, RestSocialLinkRepository],
      [AUTH_TOKENS.GraphQLSocialLinkTransformer, GraphQLSocialLinkTransformer],
      [AUTH_TOKENS.SocialLinkStartTransformer, SocialLinkStartTransformer],
      [AUTH_TOKENS.SocialLinkProvider, SocialLinkProvider],
      [AUTH_TOKENS.GraphQLProfileRepository, GraphQLProfileRepository],
      [AUTH_TOKENS.ProfileFailureTransformer, ProfileFailureTransformer],
      [AUTH_TOKENS.GraphQLProfileTransformer, GraphQLProfileTransformer],
      [AUTH_TOKENS.ProfileProvider, ProfileProvider],
      [AUTH_TOKENS.GraphQLTwoFactorSettingsRepository, GraphQLTwoFactorSettingsRepository],
      [AUTH_TOKENS.GraphQLTwoFactorSettingsTransformer, GraphQLTwoFactorSettingsTransformer],
      [AUTH_TOKENS.TwoFactorSettingsProvider, TwoFactorSettingsProvider],
      [AUTH_TOKENS.RestAvatarRepository, RestAvatarRepository],
      [AUTH_TOKENS.AvatarTransformer, AvatarTransformer],
      [AUTH_TOKENS.AvatarProvider, AvatarProvider],
    ]);
  });

  it('bundles the social link collaborators into one provider dependency', () => {
    const child = container.createChildContainer();
    const unseenFailures = { report: jest.fn() };
    const session = { token: jest.fn(), rejected: jest.fn() };
    userSettingsRegistrar.register(child);
    child.register(AUTH_TOKENS.ApolloClient, { useValue: {} });
    child.register(AUTH_TOKENS.UserServiceErrorTransformer, { useValue: {} });
    child.register(AUTH_TOKENS.SessionStore, { useValue: { token: jest.fn() } });
    child.register(AUTH_TOKENS.SessionTokenProvider, { useValue: session });
    child.register(HTTP_TOKENS.HttpsClient, { useValue: {} });
    child.register(RUNTIME_TOKENS.AppConfig, { useValue: {} });
    child.register(OBSERVABILITY_TOKENS.UnseenFailureReporter, { useValue: unseenFailures });

    expect(child.resolve(AUTH_TOKENS.SocialLinkProviderDeps)).toStrictEqual({
      repository: child.resolve(AUTH_TOKENS.GraphQLSocialLinkRepository),
      rest: child.resolve(AUTH_TOKENS.RestSocialLinkRepository),
      transformer: child.resolve(AUTH_TOKENS.GraphQLSocialLinkTransformer),
      starts: child.resolve(AUTH_TOKENS.SocialLinkStartTransformer),
      session,
      unseenFailures,
    });
  });

  it('bundles the avatar collaborators into one provider dependency', () => {
    const child = container.createChildContainer();
    const unseenFailures = { report: jest.fn() };
    const session = { token: jest.fn(), rejected: jest.fn() };
    userSettingsRegistrar.register(child);
    child.register(AUTH_TOKENS.ApolloClient, { useValue: {} });
    child.register(AUTH_TOKENS.UserServiceErrorTransformer, { useValue: {} });
    child.register(AUTH_TOKENS.SessionStore, { useValue: { token: jest.fn() } });
    child.register(AUTH_TOKENS.SessionTokenProvider, { useValue: session });
    child.register(HTTP_TOKENS.HttpsClient, { useValue: {} });
    child.register(RUNTIME_TOKENS.AppConfig, { useValue: {} });
    child.register(OBSERVABILITY_TOKENS.UnseenFailureReporter, { useValue: unseenFailures });

    expect(child.resolve(AUTH_TOKENS.AvatarProviderDeps)).toStrictEqual({
      rest: child.resolve(AUTH_TOKENS.RestAvatarRepository),
      profile: child.resolve(AUTH_TOKENS.GraphQLProfileRepository),
      transformer: child.resolve(AUTH_TOKENS.AvatarTransformer),
      session,
      unseenFailures,
    });
    expect(child.resolve(AUTH_TOKENS.AvatarProvider)).toBeInstanceOf(AvatarProvider);
  });
});
