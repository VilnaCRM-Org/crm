import 'reflect-metadata';
import { container } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import EmailTokenProvider from '@auth/data-providers/email-token-provider';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import authFeatureRegistrar from '@auth/di';
import { GraphQLEmailTokenRepository, GraphQLSocialSignInRepository } from '@auth/repositories';
import RestSignOutRepository from '@auth/repositories/rest-sign-out-repository';
import authSessionProvider from '@auth/stores/auth-session-provider';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import EmailTokenTransformer from '@auth/transformers/email-token-transformer';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';

describe('auth feature registrar', () => {
  it('registers the social sign-in, session and e-mail token classes as singletons', () => {
    const child = container.createChildContainer();
    const registerSingleton = jest.spyOn(child, 'registerSingleton');

    authFeatureRegistrar.register(child);

    expect(registerSingleton.mock.calls).toEqual([
      [AUTH_TOKENS.SocialSignInRepository, GraphQLSocialSignInRepository],
      [AUTH_TOKENS.SocialSignInTransformer, SocialSignInTransformer],
      [AUTH_TOKENS.SocialSignInProvider, SocialSignInProvider],
      [AUTH_TOKENS.RestSignOutRepository, RestSignOutRepository],
      [AUTH_TOKENS.SessionTokenProvider, SessionTokenProvider],
      [AUTH_TOKENS.EmailTokenRepository, GraphQLEmailTokenRepository],
      [AUTH_TOKENS.EmailTokenTransformer, EmailTokenTransformer],
      [AUTH_TOKENS.EmailTokenProvider, EmailTokenProvider],
    ]);
  });

  it('binds the repository, transformers and session an e-mail token redemption uses', () => {
    const child = container.createChildContainer();
    authFeatureRegistrar.register(child);
    const repository = { redeem: jest.fn() };
    const transformer = { fromFailure: jest.fn() };
    const errors = { normalize: jest.fn() };
    child.register(AUTH_TOKENS.EmailTokenRepository, { useValue: repository });
    child.register(AUTH_TOKENS.EmailTokenTransformer, { useValue: transformer });
    child.register(AUTH_TOKENS.UserServiceErrorTransformer, { useValue: errors });

    expect(child.resolve(AUTH_TOKENS.EmailTokenProviderDeps)).toEqual({
      repository,
      transformer,
      errors,
      session: authSessionProvider,
    });
    expect(child.resolve(AUTH_TOKENS.EmailTokenProvider)).toBeInstanceOf(EmailTokenProvider);
  });

  it('binds the sign-in provider, sign-out repository, store and session link of a session', () => {
    const child = container.createChildContainer();
    authFeatureRegistrar.register(child);
    const provider = { refresh: jest.fn() };
    const signOutRepository = { signOut: jest.fn() };
    const authStore = { getState: jest.fn(), setState: jest.fn() };
    const sessionLink = { endSessionFor: jest.fn() };
    child.register(AUTH_TOKENS.GraphQLSignInProvider, { useValue: provider });
    child.register(AUTH_TOKENS.RestSignOutRepository, { useValue: signOutRepository });
    child.register(AUTH_TOKENS.AuthStore, { useValue: authStore });
    child.register(AUTH_TOKENS.SessionLinkFactory, { useValue: sessionLink });

    expect(child.resolve(AUTH_TOKENS.SessionTokenProviderDeps)).toEqual({
      provider,
      signOutRepository,
      authStore,
      sessionLink,
    });
    expect(child.resolve(AUTH_TOKENS.SessionTokenProvider)).toBeInstanceOf(SessionTokenProvider);
  });

  it('binds the store, signals and session collaborators a social sign-in uses', () => {
    const child = container.createChildContainer();

    authFeatureRegistrar.register(child);

    const authStore = { setState: jest.fn() };
    const securitySignals = { signedIn: jest.fn() };
    child.register(AUTH_TOKENS.AuthStore, { useValue: authStore });
    child.register(AUTH_TOKENS.AuthSecuritySignals, { useValue: securitySignals });

    expect(child.resolve(AUTH_TOKENS.SocialSignInDeps)).toEqual({
      authState: authStore,
      securitySignals,
      session: authSessionProvider,
      signedOut: CLEARED_AUTH_STATE,
    });
    expect(child.resolve(AUTH_TOKENS.AuthSession)).toBe(authSessionProvider);
  });

  it('ends the session a container overrides, not the global one', () => {
    const child = container.createChildContainer();
    const session = { token: jest.fn(), signOut: jest.fn() };
    authFeatureRegistrar.register(child);
    child.register(AUTH_TOKENS.AuthStore, { useValue: { setState: jest.fn() } });
    child.register(AUTH_TOKENS.AuthSecuritySignals, { useValue: { signedIn: jest.fn() } });

    child.register(AUTH_TOKENS.AuthSession, { useValue: session });

    expect(child.resolve(AUTH_TOKENS.SocialSignInDeps)).toMatchObject({ session });
    expect(child.resolve<{ session: unknown }>(AUTH_TOKENS.SocialSignInDeps).session).toBe(session);
  });
});
