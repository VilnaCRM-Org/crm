import 'reflect-metadata';
import { container, type DependencyContainer } from 'tsyringe';

import userModuleRegistrar from '@/modules/user/config/di';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import ProfileProvider, {
  SocialLinkProvider,
} from '@/modules/user/features/settings/data-providers';
import GraphQLProfileRepository, {
  GraphQLSocialLinkRepository,
  RestSocialLinkRepository,
} from '@/modules/user/features/settings/repositories';
import GraphQLProfileTransformer, {
  GraphQLSocialLinkTransformer,
  SocialLinkStartTransformer,
} from '@/modules/user/features/settings/transformers';
import type { SocialLinkProviderDeps } from '@/modules/user/features/settings/types/social-link';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import GraphQLUrl from '@/modules/user/lib/user-service/get-graphql-url';
import UserServiceApiUrl from '@/modules/user/lib/user-service/user-service-api-url';
import RegistrationResponseMapper from '@/modules/user/store/registration-response-mapper';
import UserDisplayNameMapper from '@/modules/user/store/user-display-name-mapper';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import PasswordRecoveryProvider from '@auth/data-providers/password-recovery-provider';
import { GraphQLPasswordRecoveryRepository } from '@auth/repositories';
import SessionLinkFactory from '@auth/repositories/session-link-factory';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import PasswordRecoveryTransformer from '@auth/transformers/password-recovery-transformer';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import type { AuthStoreActionsDeps } from '@auth/types/auth-store-actions-deps';
import type { SessionLinkDeps } from '@auth/types/session-link-deps';
import { buildToken } from '@tests/builders';
import HTTP_TOKENS from '@vilnacrm/platform-module/https-client';
import OBSERVABILITY_TOKENS from '@vilnacrm/platform-module/observability/tokens';
import type { RejectableSession } from '@vilnacrm/platform-module/routes';
import runtimeConfigRegistrar from '@vilnacrm/platform-module/runtime-config/di';
import sessionStore from '@vilnacrm/platform-module/session';

const GRAPHQL_CLIENT_TOKENS = [AUTH_TOKENS.GraphQLUrl, AUTH_TOKENS.ApolloClient];
const ERROR_FACTORY_TOKENS = [AUTH_TOKENS.ApiStatusErrorFactory, AUTH_TOKENS.ApiErrorFactory];
const ERROR_HANDLING_TOKENS = [
  AUTH_TOKENS.AuthErrorHandler,
  AUTH_TOKENS.AuthRequestErrors,
  AUTH_TOKENS.AuthSecuritySignals,
];
const RESPONSE_MAPPER_TOKENS = [
  AUTH_TOKENS.RegistrationResponseMapper,
  AUTH_TOKENS.AuthUiErrorMapper,
];
const API_TOKENS = [AUTH_TOKENS.RegistrationAPI];
const REPOSITORY_TOKENS = [AUTH_TOKENS.AuthRepositoryDeps, AUTH_TOKENS.AuthRepository];
const PASSWORD_RECOVERY_TOKENS = [
  AUTH_TOKENS.PasswordRecoveryTransformer,
  AUTH_TOKENS.UserServiceErrorTransformer,
  AUTH_TOKENS.PasswordRecoveryRepository,
  AUTH_TOKENS.PasswordRecoveryProvider,
];
const SETTINGS_TOKENS = [
  AUTH_TOKENS.ProfileFailureTransformer,
  AUTH_TOKENS.GraphQLProfileTransformer,
  AUTH_TOKENS.GraphQLProfileRepository,
  AUTH_TOKENS.ProfileProvider,
  AUTH_TOKENS.UserDisplayNameMapper,
];
const SIGN_IN_TOKENS = [
  AUTH_TOKENS.GraphQLSignInRepository,
  AUTH_TOKENS.GraphQLSignInTransformer,
  AUTH_TOKENS.GraphQLSignInProvider,
];
const TWO_FACTOR_SETTINGS_TOKENS = [
  AUTH_TOKENS.GraphQLTwoFactorSettingsRepository,
  AUTH_TOKENS.GraphQLTwoFactorSettingsTransformer,
  AUTH_TOKENS.TwoFactorSettingsProvider,
];
const SOCIAL_LINK_TOKENS = [
  AUTH_TOKENS.UserServiceApiUrl,
  AUTH_TOKENS.GraphQLSocialLinkRepository,
  AUTH_TOKENS.RestSocialLinkRepository,
  AUTH_TOKENS.GraphQLSocialLinkTransformer,
  AUTH_TOKENS.SocialLinkStartTransformer,
  AUTH_TOKENS.SocialLinkProviderDeps,
  AUTH_TOKENS.SocialLinkProvider,
];
const AVATAR_TOKENS = [
  AUTH_TOKENS.RestAvatarRepository,
  AUTH_TOKENS.AvatarTransformer,
  AUTH_TOKENS.AvatarProviderDeps,
  AUTH_TOKENS.AvatarProvider,
];
const AUTH_STATE_TOKENS = [
  AUTH_TOKENS.AuthStore,
  AUTH_TOKENS.SessionStore,
  AUTH_TOKENS.TwoFactorStatusStore,
  AUTH_TOKENS.AuthStoreActionsDeps,
  AUTH_TOKENS.SessionLinkDeps,
];
const SESSION_LINK_TOKENS = [AUTH_TOKENS.SessionLinkFactory];
const SESSION_TOKENS = [
  AUTH_TOKENS.RestSignOutRepository,
  AUTH_TOKENS.SessionTokenProviderDeps,
  AUTH_TOKENS.SessionTokenProvider,
  AUTH_TOKENS.SessionRenewal,
];
const SOCIAL_SIGN_IN_TOKENS = [
  AUTH_TOKENS.SocialSignInRepository,
  AUTH_TOKENS.SocialSignInTransformer,
  AUTH_TOKENS.SocialSignInProvider,
  AUTH_TOKENS.SocialSignInDeps,
  AUTH_TOKENS.AuthSession,
];
const EVERY_TOKEN = [
  ...SOCIAL_SIGN_IN_TOKENS,
  ...GRAPHQL_CLIENT_TOKENS,
  ...ERROR_FACTORY_TOKENS,
  ...ERROR_HANDLING_TOKENS,
  ...RESPONSE_MAPPER_TOKENS,
  ...API_TOKENS,
  ...REPOSITORY_TOKENS,
  ...PASSWORD_RECOVERY_TOKENS,
  ...SETTINGS_TOKENS,
  ...SIGN_IN_TOKENS,
  ...TWO_FACTOR_SETTINGS_TOKENS,
  ...SOCIAL_LINK_TOKENS,
  ...AVATAR_TOKENS,
  ...AUTH_STATE_TOKENS,
  ...SESSION_LINK_TOKENS,
  ...SESSION_TOKENS,
];

function registeredContainer(): DependencyContainer {
  const child = container.createChildContainer();
  userModuleRegistrar.register(child);

  return child;
}

function expectAllRegistered(child: DependencyContainer, tokens: readonly symbol[]): void {
  tokens.forEach((token) => {
    expect([token.description, child.isRegistered(token)]).toEqual([token.description, true]);
  });
}

describe('user module composition root', () => {
  it('leaves a container untouched until register is called', () => {
    const child = container.createChildContainer();

    EVERY_TOKEN.forEach((token) => {
      expect([token.description, child.isRegistered(token)]).toEqual([token.description, false]);
    });
  });

  it('binds every auth token the module owns in a single register call', () => {
    expectAllRegistered(registeredContainer(), EVERY_TOKEN);
  });

  it('binds the graphql url and the apollo client', () => {
    const child = registeredContainer();
    runtimeConfigRegistrar.register(child);

    expectAllRegistered(child, GRAPHQL_CLIENT_TOKENS);
    expect(child.resolve(AUTH_TOKENS.GraphQLUrl)).toBeInstanceOf(GraphQLUrl);
  });

  it('binds the api error factories', () => {
    expectAllRegistered(registeredContainer(), ERROR_FACTORY_TOKENS);
  });

  it('binds the auth error handler and the auth request errors', () => {
    expectAllRegistered(registeredContainer(), ERROR_HANDLING_TOKENS);
  });

  it('binds the registration and ui error response mappers', () => {
    const child = registeredContainer();

    expectAllRegistered(child, RESPONSE_MAPPER_TOKENS);
    expect(child.resolve(AUTH_TOKENS.RegistrationResponseMapper)).toBeInstanceOf(
      RegistrationResponseMapper
    );
  });

  it('binds the registration api and declares exactly the module tokens', () => {
    expectAllRegistered(registeredContainer(), API_TOKENS);
    expect(Object.keys(AUTH_TOKENS).sort()).toEqual([
      'ApiErrorFactory',
      'ApiStatusErrorFactory',
      'ApolloClient',
      'ApolloLinkFactory',
      'ApolloLinkFactoryDeps',
      'AuthErrorHandler',
      'AuthRepository',
      'AuthRepositoryDeps',
      'AuthRequestErrors',
      'AuthSecuritySignals',
      'AuthSession',
      'AuthStore',
      'AuthStoreActionsDeps',
      'AuthUiErrorMapper',
      'AvatarProvider',
      'AvatarProviderDeps',
      'AvatarTransformer',
      'FieldViolationParser',
      'GraphQLProfileRepository',
      'GraphQLProfileTransformer',
      'GraphQLSignInProvider',
      'GraphQLSignInRepository',
      'GraphQLSignInTransformer',
      'GraphQLSocialLinkRepository',
      'GraphQLSocialLinkTransformer',
      'GraphQLTwoFactorSettingsRepository',
      'GraphQLTwoFactorSettingsTransformer',
      'GraphQLUrl',
      'PasswordRecoveryProvider',
      'PasswordRecoveryRepository',
      'PasswordRecoveryTransformer',
      'ProfileFailureTransformer',
      'ProfileProvider',
      'RegistrationAPI',
      'RegistrationResponseMapper',
      'RestAvatarRepository',
      'RestSignOutRepository',
      'RestSocialLinkRepository',
      'SessionLinkDeps',
      'SessionLinkFactory',
      'SessionRenewal',
      'SessionStore',
      'SessionTokenProvider',
      'SessionTokenProviderDeps',
      'SocialLinkProvider',
      'SocialLinkProviderDeps',
      'SocialLinkStartTransformer',
      'SocialSignInDeps',
      'SocialSignInProvider',
      'SocialSignInRepository',
      'SocialSignInTransformer',
      'TwoFactorSettingsProvider',
      'TwoFactorStatusStore',
      'UserDisplayNameMapper',
      'UserServiceApiUrl',
      'UserServiceErrorTransformer',
    ]);
  });

  it('binds the auth repository and its dependency bundle', () => {
    expectAllRegistered(registeredContainer(), REPOSITORY_TOKENS);
  });

  it('binds the social sign-in repository, transformer and provider', () => {
    const child = registeredContainer();
    const transformer = child.resolve(AUTH_TOKENS.SocialSignInTransformer);

    expectAllRegistered(child, SOCIAL_SIGN_IN_TOKENS);
    expect(transformer).toBeInstanceOf(SocialSignInTransformer);
    expect(child.resolve(AUTH_TOKENS.SocialSignInTransformer)).toBe(transformer);
  });

  it('binds the password recovery transformers, repository and provider as singletons', () => {
    const child = registeredContainer();

    expectAllRegistered(child, PASSWORD_RECOVERY_TOKENS);
    child.register(AUTH_TOKENS.ApolloClient, { useValue: {} });
    child.register(OBSERVABILITY_TOKENS.UnseenFailureReporter, { useValue: {} });
    const provider = child.resolve(AUTH_TOKENS.PasswordRecoveryProvider);
    expect(provider).toBeInstanceOf(PasswordRecoveryProvider);
    expect(child.resolve(AUTH_TOKENS.PasswordRecoveryProvider)).toBe(provider);
    expect(child.resolve(AUTH_TOKENS.PasswordRecoveryRepository)).toBeInstanceOf(
      GraphQLPasswordRecoveryRepository
    );
    expect(child.resolve(AUTH_TOKENS.PasswordRecoveryTransformer)).toBeInstanceOf(
      PasswordRecoveryTransformer
    );
    expect(child.resolve(AUTH_TOKENS.UserServiceErrorTransformer)).toBeInstanceOf(
      UserServiceErrorTransformer
    );
  });

  it('binds the settings collaborators and the display-name mapper as singletons', () => {
    const child = registeredContainer();

    expectAllRegistered(child, SETTINGS_TOKENS);
    child.register(AUTH_TOKENS.ApolloClient, { useValue: {} });
    child.register(OBSERVABILITY_TOKENS.UnseenFailureReporter, { useValue: {} });
    const provider = child.resolve(AUTH_TOKENS.ProfileProvider);
    expect(provider).toBeInstanceOf(ProfileProvider);
    expect(child.resolve(AUTH_TOKENS.ProfileProvider)).toBe(provider);
    const repository = child.resolve(AUTH_TOKENS.GraphQLProfileRepository);
    expect(repository).toBeInstanceOf(GraphQLProfileRepository);
    expect(child.resolve(AUTH_TOKENS.GraphQLProfileRepository)).toBe(repository);
    const transformer = child.resolve(AUTH_TOKENS.GraphQLProfileTransformer);
    expect(transformer).toBeInstanceOf(GraphQLProfileTransformer);
    expect(child.resolve(AUTH_TOKENS.GraphQLProfileTransformer)).toBe(transformer);
    const displayNameMapper = child.resolve(AUTH_TOKENS.UserDisplayNameMapper);
    expect(displayNameMapper).toBeInstanceOf(UserDisplayNameMapper);
    expect(child.resolve(AUTH_TOKENS.UserDisplayNameMapper)).toBe(displayNameMapper);
  });

  it('binds the graphql sign-in repository, transformer and provider', () => {
    expectAllRegistered(registeredContainer(), SIGN_IN_TOKENS);
  });

  it('binds the two-factor settings repository, transformer and provider', () => {
    expectAllRegistered(registeredContainer(), TWO_FACTOR_SETTINGS_TOKENS);
  });

  it('binds the avatar repository, transformer and provider', () => {
    expectAllRegistered(registeredContainer(), AVATAR_TOKENS);
  });

  it('binds the social link repositories, transformers and provider as singletons', () => {
    const child = registeredContainer();

    expectAllRegistered(child, SOCIAL_LINK_TOKENS);
    const unseenFailures = { marker: 'unseen-failure-reporter' };
    child.register(AUTH_TOKENS.ApolloClient, { useValue: {} });
    child.register(HTTP_TOKENS.HttpsClient, { useValue: {} });
    child.register(OBSERVABILITY_TOKENS.UnseenFailureReporter, { useValue: unseenFailures });
    child.register(OBSERVABILITY_TOKENS.ObservabilityService, { useValue: {} });
    runtimeConfigRegistrar.register(child);
    const provider = child.resolve(AUTH_TOKENS.SocialLinkProvider);
    expect(provider).toBeInstanceOf(SocialLinkProvider);
    expect(child.resolve(AUTH_TOKENS.SocialLinkProvider)).toBe(provider);
    const singletons = [
      [AUTH_TOKENS.UserServiceApiUrl, UserServiceApiUrl],
      [AUTH_TOKENS.GraphQLSocialLinkRepository, GraphQLSocialLinkRepository],
      [AUTH_TOKENS.RestSocialLinkRepository, RestSocialLinkRepository],
      [AUTH_TOKENS.GraphQLSocialLinkTransformer, GraphQLSocialLinkTransformer],
      [AUTH_TOKENS.SocialLinkStartTransformer, SocialLinkStartTransformer],
    ] as const;
    singletons.forEach(([token, type]) => {
      const instance = child.resolve(token);
      expect(instance).toBeInstanceOf(type);
      expect(child.resolve(token)).toBe(instance);
    });
    const deps = child.resolve<SocialLinkProviderDeps>(AUTH_TOKENS.SocialLinkProviderDeps);
    expect(deps).toStrictEqual({
      repository: child.resolve(AUTH_TOKENS.GraphQLSocialLinkRepository),
      rest: child.resolve(AUTH_TOKENS.RestSocialLinkRepository),
      transformer: child.resolve(AUTH_TOKENS.GraphQLSocialLinkTransformer),
      starts: child.resolve(AUTH_TOKENS.SocialLinkStartTransformer),
      session: child.resolve(AUTH_TOKENS.SessionTokenProvider),
      unseenFailures,
    });
    expect(deps.unseenFailures).toBe(unseenFailures);
  });

  it('renews a rejected token through the session token provider only when asked', async () => {
    const child = registeredContainer();
    const token = buildToken();
    const rejected = jest.fn().mockResolvedValue('refreshed');
    child.register(AUTH_TOKENS.SessionTokenProvider, { useValue: { rejected } });

    const renewal = child.resolve<RejectableSession>(AUTH_TOKENS.SessionRenewal);
    expect(rejected).not.toHaveBeenCalled();

    await expect(renewal.rejected(token)).resolves.toBe('refreshed');
    expect(rejected).toHaveBeenCalledWith(token);
  });

  it('binds the session link factory as a singleton over the session link bundle', () => {
    const child = registeredContainer();
    child.register(OBSERVABILITY_TOKENS.ObservabilityService, { useValue: {} });

    expectAllRegistered(child, SESSION_LINK_TOKENS);
    const factory = child.resolve(AUTH_TOKENS.SessionLinkFactory);
    expect(factory).toBeInstanceOf(SessionLinkFactory);
    expect(child.resolve(AUTH_TOKENS.SessionLinkFactory)).toBe(factory);
  });

  it('binds the auth store and the store action dependency bundle', () => {
    expectAllRegistered(registeredContainer(), AUTH_STATE_TOKENS);
  });

  it('binds the container-free auth store singleton by value, not by construction', () => {
    const child = registeredContainer();

    expect(child.resolve(AUTH_TOKENS.AuthStore)).toBe(useAuthStore);
  });

  it('binds the platform session singleton by value, not by construction', () => {
    const child = registeredContainer();

    expect(child.resolve(AUTH_TOKENS.SessionStore)).toBe(sessionStore);
  });

  it('binds the two-factor status store singleton by value, not by construction', () => {
    const child = registeredContainer();

    expect(child.resolve(AUTH_TOKENS.TwoFactorStatusStore)).toBe(twoFactorStatusStore);
  });

  it('registers no sandbox demo token and keeps it out of the store deps', () => {
    const child = registeredContainer();
    child.register(AUTH_TOKENS.AuthRepository, { useValue: {} });
    child.register(AUTH_TOKENS.AuthRequestErrors, { useValue: {} });
    child.register(AUTH_TOKENS.AuthSecuritySignals, { useValue: {} });

    expect(Object.keys(AUTH_TOKENS)).not.toContain('SandboxDemoSessionProvider');
    expect(
      Object.keys(child.resolve<AuthStoreActionsDeps>(AUTH_TOKENS.AuthStoreActionsDeps)).sort()
    ).toEqual(['authRequestErrors', 'authState', 'repository', 'securitySignals']);
  });

  it('hands the session link the session-ending collaborators and the cleared auth state', () => {
    const child = registeredContainer();

    const deps = child.resolve<SessionLinkDeps>(AUTH_TOKENS.SessionLinkDeps);

    expect(deps.authStore).toBe(useAuthStore);
    expect(deps.sessionStore).toBe(sessionStore);
    expect(deps.signedOut).toBe(CLEARED_AUTH_STATE);
    expect(Object.keys(deps).sort()).toEqual([
      'authStore',
      'errors',
      'session',
      'sessionStore',
      'signedOut',
    ]);
    expect(deps.errors).toBe(child.resolve(AUTH_TOKENS.UserServiceErrorTransformer));
  });

  it('registers the mappers as singletons rather than per-resolve instances', () => {
    const child = registeredContainer();

    const mapper = child.resolve(AUTH_TOKENS.RegistrationResponseMapper);

    expect(child.resolve(AUTH_TOKENS.RegistrationResponseMapper)).toBe(mapper);
  });
});
