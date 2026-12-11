import 'reflect-metadata';
import { container } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import SessionTokenProvider from '@auth/data-providers/session-token-provider';
import SocialSignInProvider from '@auth/data-providers/social-sign-in-provider';
import authFeatureRegistrar from '@auth/di';
import { RestSocialSignInRepository } from '@auth/repositories';
import RestSignOutRepository from '@auth/repositories/rest-sign-out-repository';
import authSessionProvider from '@auth/stores/auth-session-provider';
import { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import SocialSignInTransformer from '@auth/transformers/social-sign-in-transformer';
import { buildToken } from '@tests/builders';
import type { RejectableSession } from '@vilnacrm/platform-module/routes';

describe('auth feature registrar', () => {
  it('registers the social sign-in and session classes as singletons', () => {
    const child = container.createChildContainer();
    const registerSingleton = jest.spyOn(child, 'registerSingleton');

    authFeatureRegistrar.register(child);

    expect(registerSingleton.mock.calls).toEqual([
      [AUTH_TOKENS.SocialSignInRepository, RestSocialSignInRepository],
      [AUTH_TOKENS.SocialSignInTransformer, SocialSignInTransformer],
      [AUTH_TOKENS.SocialSignInProvider, SocialSignInProvider],
      [AUTH_TOKENS.RestSignOutRepository, RestSignOutRepository],
      [AUTH_TOKENS.SessionTokenProvider, SessionTokenProvider],
    ]);
  });

  it('binds the sign-in provider, session store and session link', () => {
    const child = container.createChildContainer();
    authFeatureRegistrar.register(child);
    const provider = { refresh: jest.fn() };
    const sessionStore = { token: jest.fn(), refreshToken: jest.fn(), establish: jest.fn() };
    const sessionLink = { endSessionFor: jest.fn() };
    child.register(AUTH_TOKENS.GraphQLSignInProvider, { useValue: provider });
    child.register(AUTH_TOKENS.SessionStore, { useValue: sessionStore });
    child.register(AUTH_TOKENS.SessionLinkFactory, { useValue: sessionLink });

    expect(child.resolve(AUTH_TOKENS.SessionTokenProviderDeps)).toEqual({
      provider,
      sessionStore,
      sessionLink,
    });
    expect(child.resolve(AUTH_TOKENS.SessionTokenProvider)).toBeInstanceOf(SessionTokenProvider);
  });

  it('renews a rejected token through the session token provider on demand', async () => {
    const child = container.createChildContainer();
    authFeatureRegistrar.register(child);
    const token = buildToken();
    const rejected = jest.fn().mockResolvedValue('transient');
    child.register(AUTH_TOKENS.SessionTokenProvider, { useValue: { rejected } });

    const renewal = child.resolve<RejectableSession>(AUTH_TOKENS.SessionRenewal);

    expect(rejected).not.toHaveBeenCalled();
    await expect(renewal.rejected(token)).resolves.toBe('transient');
    expect(rejected).toHaveBeenCalledWith(token);
  });

  it('binds the store, signals and session collaborators a social sign-in uses', () => {
    const child = container.createChildContainer();

    authFeatureRegistrar.register(child);

    const authStore = { setState: jest.fn() };
    const securitySignals = { signedIn: jest.fn() };
    const sessionStore = { token: jest.fn(), establish: jest.fn(), subscribe: jest.fn() };
    const twoFactorStatus = { record: jest.fn() };
    child.register(AUTH_TOKENS.AuthStore, { useValue: authStore });
    child.register(AUTH_TOKENS.AuthSecuritySignals, { useValue: securitySignals });
    child.register(AUTH_TOKENS.SessionStore, { useValue: sessionStore });
    child.register(AUTH_TOKENS.TwoFactorStatusStore, { useValue: twoFactorStatus });

    expect(child.resolve(AUTH_TOKENS.SocialSignInDeps)).toEqual({
      authState: authStore,
      securitySignals,
      session: authSessionProvider,
      sessionStore,
      signedOut: CLEARED_AUTH_STATE,
      twoFactorStatus,
    });
    expect(child.resolve(AUTH_TOKENS.AuthSession)).toBe(authSessionProvider);
  });

  it('ends the session a container overrides, not the global one', () => {
    const child = container.createChildContainer();
    const session = { token: jest.fn(), signOut: jest.fn() };
    authFeatureRegistrar.register(child);
    child.register(AUTH_TOKENS.AuthStore, { useValue: { setState: jest.fn() } });
    child.register(AUTH_TOKENS.AuthSecuritySignals, { useValue: { signedIn: jest.fn() } });
    child.register(AUTH_TOKENS.SessionStore, { useValue: { token: jest.fn() } });
    child.register(AUTH_TOKENS.TwoFactorStatusStore, { useValue: { record: jest.fn() } });

    child.register(AUTH_TOKENS.AuthSession, { useValue: session });

    expect(child.resolve(AUTH_TOKENS.SocialSignInDeps)).toMatchObject({ session });
    expect(child.resolve<{ session: unknown }>(AUTH_TOKENS.SocialSignInDeps).session).toBe(session);
  });
});
