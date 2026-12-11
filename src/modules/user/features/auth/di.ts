import type { DependencyContainer } from 'tsyringe';
import type { StoreApi } from 'zustand';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { TwoFactorStatusRecorder } from '@/modules/user/types/two-factor/two-factor-status';
import GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import {
  RestSocialSignInRepository,
  RestSignOutRepository,
  type SessionLinkFactory,
} from '@auth/repositories';
import authSessionProvider from '@auth/stores/auth-session-provider';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import type { AuthState } from '@auth/types/auth-store';
import type { EarlierSession } from '@auth/types/earlier-session';
import type { SessionTokenProviderDeps } from '@auth/types/session/session-token-provider-deps';
import type { SocialSignInDeps } from '@auth/types/social-sign-in/social-sign-in-deps';
import type AuthSecuritySignals from '@auth/utils/auth-security-signals';
import type { ModuleRegistrar } from '@vilnacrm/platform-module/di/types';
import type { RejectableSession, SessionRejection } from '@vilnacrm/platform-module/routes';
import type { PlatformSession } from '@vilnacrm/platform-module/session/types';

// The social sign-in and session bindings (specs/social-sign-in,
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
        sessionStore: c.resolve<PlatformSession>(AUTH_TOKENS.SessionStore),
        signedOut: CLEARED_AUTH_STATE,
        twoFactorStatus: c.resolve<TwoFactorStatusRecorder>(AUTH_TOKENS.TwoFactorStatusStore),
      }),
    });
    this.registerSession(container);
  }

  private registerSession(container: DependencyContainer): void {
    container.registerSingleton(AUTH_TOKENS.RestSignOutRepository, RestSignOutRepository);
    container.register<SessionTokenProviderDeps>(AUTH_TOKENS.SessionTokenProviderDeps, {
      useFactory: (c) => ({
        provider: c.resolve<GraphQLSignInProvider>(AUTH_TOKENS.GraphQLSignInProvider),
        sessionStore: c.resolve<PlatformSession>(AUTH_TOKENS.SessionStore),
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
