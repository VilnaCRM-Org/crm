import type { DependencyContainer } from 'tsyringe';
import type { StoreApi } from 'zustand';

import type { ModuleRegistrar } from '@/config/types/module-registrar';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { RejectableSession, SessionRejection } from '@/routes/types/protected-outlet-context';
import EmailTokenProvider from '@auth/data-providers/email-token-provider';
import GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import {
  GraphQLEmailTokenRepository,
  RestSocialSignInRepository,
  RestSignOutRepository,
  type SessionLinkFactory,
} from '@auth/repositories';
import authSessionProvider from '@auth/stores/auth-session-provider';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import type { AuthState } from '@auth/types/auth-store';
import type { EarlierSession } from '@auth/types/earlier-session';
import type { EmailTokenProviderDeps } from '@auth/types/email-token/email-token-provider-deps';
import type { SessionTokenProviderDeps } from '@auth/types/session/session-token-provider-deps';
import type { SocialSignInDeps } from '@auth/types/social-sign-in/social-sign-in-deps';
import type AuthSecuritySignals from '@auth/utils/auth-security-signals';

// The social sign-in, session and e-mail token bindings (specs/social-sign-in,
// specs/user-service-v292-wiring).
// The user module's composition root calls this registrar, so it still owns every binding of the
// module; they live in the auth feature because the root file is at its rust-code-analysis volume
// budget (config/metrics-policy.json).
class AuthFeatureRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.SocialSignInRepository, RestSocialSignInRepository);
    container.registerSingleton(AUTH_TOKENS.SocialSignInTransformer, SocialSignInTransformer);
    container.registerSingleton(AUTH_TOKENS.SocialSignInProvider, SocialSignInProvider);
    container.register<EarlierSession>(AUTH_TOKENS.AuthSession, { useValue: authSessionProvider });
    container.register<SocialSignInDeps>(AUTH_TOKENS.SocialSignInDeps, {
      useFactory: (c) => ({
        authState: c.resolve<StoreApi<AuthState>>(AUTH_TOKENS.AuthStore),
        securitySignals: c.resolve<AuthSecuritySignals>(AUTH_TOKENS.AuthSecuritySignals),
        session: c.resolve<EarlierSession>(AUTH_TOKENS.AuthSession),
        signedOut: CLEARED_AUTH_STATE,
      }),
    });
    this.registerSession(container);
    this.registerEmailTokens(container);
  }

  private registerEmailTokens(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.EmailTokenRepository, GraphQLEmailTokenRepository);
    container.registerSingleton(AUTH_TOKENS.EmailTokenTransformer, EmailTokenTransformer);
    container.register<EmailTokenProviderDeps>(AUTH_TOKENS.EmailTokenProviderDeps, {
      useFactory: (c) => ({
        repository: c.resolve<GraphQLEmailTokenRepository>(AUTH_TOKENS.EmailTokenRepository),
        transformer: c.resolve<EmailTokenTransformer>(AUTH_TOKENS.EmailTokenTransformer),
        errors: c.resolve<UserServiceErrorTransformer>(AUTH_TOKENS.UserServiceErrorTransformer),
        session: c.resolve<EarlierSession>(AUTH_TOKENS.AuthSession),
      }),
    });
    container.registerSingleton(AUTH_TOKENS.EmailTokenProvider, EmailTokenProvider);
  }

  private registerSession(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.RestSignOutRepository, RestSignOutRepository);
    container.register<SessionTokenProviderDeps>(AUTH_TOKENS.SessionTokenProviderDeps, {
      useFactory: (c) => ({
        provider: c.resolve<GraphQLSignInProvider>(AUTH_TOKENS.GraphQLSignInProvider),
        signOutRepository: c.resolve<RestSignOutRepository>(AUTH_TOKENS.RestSignOutRepository),
        authStore: c.resolve<StoreApi<AuthState>>(AUTH_TOKENS.AuthStore),
        sessionLink: c.resolve<SessionLinkFactory>(AUTH_TOKENS.SessionLinkFactory),
      }),
    });
    container.registerSingleton(AUTH_TOKENS.SessionTokenProvider, SessionTokenProvider);
    container.register<RejectableSession>(AUTH_TOKENS.SessionRenewal, {
      useFactory: (c) => ({
        rejected: (token): Promise<SessionRejection> =>
          c.resolve<SessionTokenProvider>(AUTH_TOKENS.SessionTokenProvider).rejected(token),
      }),
    });
  }
}

const authFeatureRegistrar = new AuthFeatureRegistrar();

export default authFeatureRegistrar;
