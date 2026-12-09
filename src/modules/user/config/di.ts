import { ApolloClient, InMemoryCache, type NormalizedCacheObject } from '@apollo/client';
import { instanceCachingFactory, type DependencyContainer } from 'tsyringe';
import type { StoreApi } from 'zustand';

import sandboxDemoSessionProvider, {
  type SandboxDemoSessionProvider,
} from '@/config/env/sandbox-demo-session-provider';
import userSettingsRegistrar from '@/modules/user/features/settings/di';
import type ApolloLinkFactory from '@/modules/user/lib/apollo/apollo-link-factory';
import apolloLinkRegistrar from '@/modules/user/lib/apollo/di';
import GraphQLUrl from '@/modules/user/lib/user-service/get-graphql-url';
import AuthUiErrorMapper from '@/modules/user/store/auth-ui-error-mapper';
import RegistrationResponseMapper from '@/modules/user/store/registration-response-mapper';
import UserDisplayNameMapper from '@/modules/user/store/user-display-name-mapper';
import UserServiceErrorTransformer from '@/modules/user/transformers';
import FieldViolationParser from '@/modules/user/transformers/field-violation-parser';
import GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import PasswordRecoveryProvider from '@auth/data-providers/password-recovery-provider';
import authFeatureRegistrar from '@auth/di';
import {
  ApiErrorFactory,
  ApiStatusErrorFactory,
  AuthErrorFactory,
  GraphQLPasswordRecoveryRepository,
  GraphQLSignInRepository,
  RegistrationAPI,
} from '@auth/repositories';
import AuthRepositoryImpl from '@auth/repositories/auth-repository-impl';
import SessionLinkFactory from '@auth/repositories/session-link-factory';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import GraphQLSignInTransformer from '@auth/transformers/graphql-sign-in-transformer';
import PasswordRecoveryTransformer from '@auth/transformers/password-recovery-transformer';
import type { AuthRepository } from '@auth/types/auth-repository';
import type { AuthRepositoryDeps } from '@auth/types/auth-repository-deps';
import type { AuthState } from '@auth/types/auth-store';
import type { AuthStoreActionsDeps } from '@auth/types/auth-store-actions-deps';
import type { SessionLinkDeps } from '@auth/types/session-link-deps';
import AuthErrorHandler from '@auth/utils/auth-error-handler';
import AuthRequestErrors from '@auth/utils/auth-request-errors';
import AuthSecuritySignals from '@auth/utils/auth-security-signals';
import type { ModuleRegistrar } from '@vilnacrm/crm-platform/di/types';
import type AbortErrorDetector from '@vilnacrm/crm-platform/errors/abort-error-detector';
import ERROR_UTILS_TOKENS from '@vilnacrm/crm-platform/errors/tokens';
import type { RejectableSession } from '@vilnacrm/crm-platform/routes';
import sessionStore from '@vilnacrm/crm-platform/session';
import type { PlatformSession } from '@vilnacrm/crm-platform/session/types';

import AUTH_TOKENS from './tokens';

class UserModuleRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    this.registerGraphqlClient(container);
    this.registerErrorHandling(container);
    this.registerResponseMappers(container);
    this.registerUserServiceProviders(container);
    this.registerRepository(container);
    this.registerAuthState(container);
    this.registerSessionLink(container);
    authFeatureRegistrar.register(container);
    userSettingsRegistrar.register(container);
  }

  // The auth store stays a container-free module singleton so the auth page paints without
  // tsyringe (issue #115). Registering it as a value is what lets the container-resolved store
  // actions inject it instead of value-importing it (issue #130).
  private registerAuthState(container: DependencyContainer): void {
    container.register(AUTH_TOKENS.AuthStore, { useValue: useAuthStore });
    container.register<PlatformSession>(AUTH_TOKENS.SessionStore, { useValue: sessionStore });
    container.register(AUTH_TOKENS.SandboxDemoSessionProvider, {
      useValue: sandboxDemoSessionProvider,
    });
    container.register<AuthStoreActionsDeps>(AUTH_TOKENS.AuthStoreActionsDeps, {
      useFactory: (c) => ({
        repository: c.resolve<AuthRepository>(AUTH_TOKENS.AuthRepository),
        authRequestErrors: c.resolve<AuthRequestErrors>(AUTH_TOKENS.AuthRequestErrors),
        authState: c.resolve<StoreApi<AuthState>>(AUTH_TOKENS.AuthStore),
        securitySignals: c.resolve<AuthSecuritySignals>(AUTH_TOKENS.AuthSecuritySignals),
      }),
    });
  }

  private registerSessionLink(container: DependencyContainer): void {
    container.register<SessionLinkDeps>(AUTH_TOKENS.SessionLinkDeps, {
      useFactory: (c) => ({
        authStore: c.resolve<StoreApi<AuthState>>(AUTH_TOKENS.AuthStore),
        sessionStore: c.resolve<PlatformSession>(AUTH_TOKENS.SessionStore),
        signedOut: CLEARED_AUTH_STATE,
        sandboxDemoSession: c.resolve<SandboxDemoSessionProvider>(
          AUTH_TOKENS.SandboxDemoSessionProvider
        ),
        errors: c.resolve<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer),
        session: c.resolve<RejectableSession>(AUTH_TOKENS.SessionRenewal),
      }),
    });
    container.registerSingleton(AUTH_TOKENS.SessionLinkFactory, SessionLinkFactory);
  }

  private registerGraphqlClient(container: DependencyContainer): void {
    apolloLinkRegistrar.register(container);
    container.registerSingleton(AUTH_TOKENS.GraphQLUrl, GraphQLUrl);
    container.register<ApolloClient<NormalizedCacheObject>>(AUTH_TOKENS.ApolloClient, {
      useFactory: instanceCachingFactory((c) => {
        const uri = c.resolve<GraphQLUrl>(AUTH_TOKENS.GraphQLUrl).resolve();
        const link = c.resolve<ApolloLinkFactory>(AUTH_TOKENS.ApolloLinkFactory).build(uri);
        const session = c.resolve<SessionLinkFactory>(AUTH_TOKENS.SessionLinkFactory).build();
        return new ApolloClient<NormalizedCacheObject>({
          link: session.concat(link),
          cache: new InMemoryCache(),
        });
      }),
    });
  }

  private registerErrorHandling(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.ApiStatusErrorFactory, ApiStatusErrorFactory);
    container.registerSingleton(AUTH_TOKENS.ApiErrorFactory, ApiErrorFactory);
    container.registerSingleton(AUTH_TOKENS.AuthErrorHandler, AuthErrorHandler);
    container.registerSingleton(AUTH_TOKENS.AuthRequestErrors, AuthRequestErrors);
    container.registerSingleton(AUTH_TOKENS.AuthSecuritySignals, AuthSecuritySignals);
  }

  private registerResponseMappers(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.RegistrationResponseMapper, RegistrationResponseMapper);
    container.registerSingleton(AUTH_TOKENS.AuthUiErrorMapper, AuthUiErrorMapper);
    container.registerSingleton(
      AUTH_TOKENS.PasswordRecoveryTransformer,
      PasswordRecoveryTransformer
    );
    container.registerSingleton(AUTH_TOKENS.FieldViolationParser, FieldViolationParser);
    container.register<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer, {
      useFactory: instanceCachingFactory(
        (c) =>
          new UserServiceErrorTransformer(
            c.resolve<FieldViolationParser>(AUTH_TOKENS.FieldViolationParser)
          )
      ),
    });
    container.registerSingleton(AUTH_TOKENS.UserDisplayNameMapper, UserDisplayNameMapper);
  }

  private registerUserServiceProviders(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.RegistrationAPI, RegistrationAPI);
    container.registerSingleton(AUTH_TOKENS.GraphQLSignInRepository, GraphQLSignInRepository);
    container.registerSingleton(AUTH_TOKENS.GraphQLSignInTransformer, GraphQLSignInTransformer);
    container.registerSingleton(AUTH_TOKENS.GraphQLSignInProvider, GraphQLSignInProvider);
  }

  private registerRepository(container: DependencyContainer): void {
    container.register<AuthRepositoryDeps>(AUTH_TOKENS.AuthRepositoryDeps, {
      useFactory: (c) => this.buildAuthRepositoryDeps(c),
    });
    container.registerSingleton(AUTH_TOKENS.AuthRepository, AuthRepositoryImpl);
    container.registerSingleton(
      AUTH_TOKENS.PasswordRecoveryRepository,
      GraphQLPasswordRecoveryRepository
    );
    container.registerSingleton(AUTH_TOKENS.PasswordRecoveryProvider, PasswordRecoveryProvider);
  }

  private buildAuthRepositoryDeps(c: DependencyContainer): AuthRepositoryDeps {
    return {
      registrationAPI: c.resolve<RegistrationAPI>(AUTH_TOKENS.RegistrationAPI),
      registrationResponseMapper: c.resolve<RegistrationResponseMapper>(
        AUTH_TOKENS.RegistrationResponseMapper
      ),
      authUiErrorMapper: c.resolve<AuthUiErrorMapper>(AUTH_TOKENS.AuthUiErrorMapper),
      abortDetector: c.resolve<AbortErrorDetector>(ERROR_UTILS_TOKENS.AbortErrorDetector),
      authErrorFactory: c.resolve(AuthErrorFactory),
    };
  }
}

export default new UserModuleRegistrar();
