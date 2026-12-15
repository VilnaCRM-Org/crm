import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import RecoveryCodesBanner from '@auth/components/recovery-codes-banner';
import TwoFactorChallenge from '@auth/routes/two-factor';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { RouteModule } from '@vilnacrm/platform-module/routes';

jest.mock('@auth/assets/chevron-left.svg', () => ({
  __esModule: true,
  ReactComponent: (): null => null,
}));

// The whole contract is one module-level literal, so it is evaluated inside the test body. Loaded
// at import scope its mutants carry no per-test coverage and are only reported `Ignored` when some
// unrelated suite in the same shard happens to pull the route registry — which made the file's
// classification depend on shard packing rather than on an assertion (issue #171).
type PageModule = Promise<{ default: unknown }>;

const loadAuthRoutes = (): Promise<RouteModule> =>
  loadIsolated(async () => (await import('@auth/routes')).default);

describe('auth route contract', () => {
  it('provides the user renewer to the platform session when the contract loads', async () => {
    const loaded = await loadIsolated(async () => {
      const session = (await import('@vilnacrm/platform-module/session')).default;
      const provide = jest.spyOn(session, 'provide');
      const adapter = (await import('@auth/data-providers/session-renewal-adapter')).default;
      await import('@auth/routes');
      return { provide, adapter };
    });

    expect(loaded.provide).toHaveBeenCalledTimes(1);
    expect(loaded.provide).toHaveBeenCalledWith(loaded.adapter);
    loaded.provide.mockRestore();
  });

  it('is registered under the auth module id', async () => {
    expect((await loadAuthRoutes()).id).toBe('user.auth');
  });

  it('declares only the recovery-codes banner as its shell slot', async () => {
    const { shell } = await loadAuthRoutes();

    expect(Object.keys(shell ?? {})).toEqual(['banner']);
    await expect(shell?.banner?.()).resolves.toMatchObject({ default: RecoveryCodesBanner });
  });

  it('declares the sign-in, sign-up, recovery, social and e-mail token routes', async () => {
    const { routes } = await loadAuthRoutes();

    expect(routes.map((route) => route.path)).toEqual([
      USER_ROUTE_PATHS.signUp,
      USER_ROUTE_PATHS.signIn,
      USER_ROUTE_PATHS.twoFactorChallenge,
      USER_ROUTE_PATHS.passwordRecovery,
      USER_ROUTE_PATHS.passwordReset,
      USER_ROUTE_PATHS.socialCallback,
      USER_ROUTE_PATHS.socialLinkReturn,
      USER_ROUTE_PATHS.confirmEmail,
      USER_ROUTE_PATHS.emailChangeConfirm,
      USER_ROUTE_PATHS.emailChangeCancel,
    ]);
  });

  it('titles each route with its own localized page-title key', async () => {
    const { routes } = await loadAuthRoutes();

    expect(routes.map((route) => route.meta)).toEqual([
      { titleKey: 'sign_up.title' },
      { titleKey: 'sign_in.title' },
      { titleKey: 'two_factor.title' },
      { titleKey: 'password_recovery.title' },
      { titleKey: 'password_reset.title' },
      { titleKey: 'auth.social.callback_title' },
      { titleKey: 'auth.social.link_title' },
      { titleKey: 'email_token.page_title.confirm_email' },
      { titleKey: 'email_token.page_title.confirm_email_change' },
      { titleKey: 'email_token.page_title.cancel_email_change' },
    ]);
  });

  it('leaves every route public and lazily loaded', async () => {
    const { routes } = await loadAuthRoutes();

    expect(routes.map((route) => route.guard)).toEqual([
      'public',
      'public',
      'public',
      'public',
      'public',
      'public',
      'public',
      'public',
      'public',
      'public',
    ]);
    routes.forEach((route) => {
      expect(typeof route.load).toBe('function');
    });
  });

  it('declares the challenge as a flag-free public route', async () => {
    const { routes } = await loadAuthRoutes();
    const challenge = routes.find((route) => route.path === USER_ROUTE_PATHS.twoFactorChallenge);

    expect(challenge).toEqual({
      path: '/sign-in/two-factor',
      guard: 'public',
      load: expect.any(Function),
      meta: { titleKey: 'two_factor.title' },
    });
    expect(challenge).not.toHaveProperty('flag');
  });

  it('lazily loads the two-factor challenge page module', async () => {
    const { routes } = await loadAuthRoutes();
    const challenge = routes.find((route) => route.path === USER_ROUTE_PATHS.twoFactorChallenge);

    await expect(challenge?.load()).resolves.toMatchObject({ default: TwoFactorChallenge });
  });

  it('loads the social callback page lazily from its own module', async () => {
    const { routes } = await loadAuthRoutes();
    const route = routes.find((candidate) => candidate.path === USER_ROUTE_PATHS.socialCallback);
    const { default: SocialCallback } = await import('@auth/routes/social-callback');

    await expect(route?.load?.()).resolves.toMatchObject({ default: SocialCallback });
  });

  it('loads the social link return page lazily from its own module', async () => {
    const { routes } = await loadAuthRoutes();
    const route = routes.find((candidate) => candidate.path === USER_ROUTE_PATHS.socialLinkReturn);
    const { default: SocialLinkReturn } = await import('@auth/routes/social-link-return');

    await expect(route?.load?.()).resolves.toMatchObject({ default: SocialLinkReturn });
  });

  it.each<[string, () => PageModule]>([
    [USER_ROUTE_PATHS.confirmEmail, async (): PageModule => import('@auth/routes/confirm-email')],
    [
      USER_ROUTE_PATHS.emailChangeConfirm,
      async (): PageModule => import('@auth/routes/email-change-confirm'),
    ],
    [
      USER_ROUTE_PATHS.emailChangeCancel,
      async (): PageModule => import('@auth/routes/email-change-cancel'),
    ],
  ])('loads the %s page lazily from its own module', async (path, importPage) => {
    const { routes } = await loadAuthRoutes();
    const route = routes.find((candidate) => candidate.path === path);
    const { default: Page } = await importPage();

    await expect(route?.load?.()).resolves.toMatchObject({ default: Page });
  });
});
