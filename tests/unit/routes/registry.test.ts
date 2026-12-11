import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import registry from '@/routes/registry';
import ROUTE_PATHS from '@/routes/route-paths';

describe('route registry', () => {
  it('collects the module route contracts in composition order with unique ids', () => {
    const ids = registry.items.map((module) => module.id);

    expect(ids).toEqual(['app.shell', 'user.auth', 'user.settings', 'notifications.notifications']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('declares every route with a loader and a locatable target', () => {
    registry.items.forEach((module) => {
      module.routes.forEach((route) => {
        expect(typeof route.load).toBe('function');
        expect(route.index === true || typeof route.path === 'string').toBe(true);
      });
    });
  });

  it('declares the app-shell home (protected) and 404 (public) routes', () => {
    const shell = registry.items.find((module) => module.id === 'app.shell');
    // Select by stable identity, not array position, so reordering can't silently
    // pass with the wrong fixtures.
    const home = shell?.routes.find((route) => route.index === true);
    const notFound = shell?.routes.find((route) => route.path === ROUTE_PATHS.notFound);

    expect(home?.guard).toBe('protected');
    expect(home?.meta?.permission).toBe('app.home');
    expect(notFound).toBeDefined();
    expect(notFound?.guard).toBe('public');
  });

  it('declares the 403 and 5xx error pages as public app-shell routes (#309)', () => {
    const shell = registry.items.find((module) => module.id === 'app.shell');
    const forbidden = shell?.routes.find((route) => route.path === ROUTE_PATHS.forbidden);
    const serverError = shell?.routes.find((route) => route.path === ROUTE_PATHS.serverError);

    expect(forbidden?.guard).toBe('public');
    expect(serverError?.guard).toBe('public');
    expect(shell?.routes.map((route) => route.path)).toEqual([
      undefined,
      ROUTE_PATHS.boards,
      ROUTE_PATHS.products,
      ROUTE_PATHS.orders,
      ROUTE_PATHS.contacts,
      ROUTE_PATHS.analytics,
      ROUTE_PATHS.settingsIntegrations,
      ROUTE_PATHS.settingsWebhooks,
      ROUTE_PATHS.settingsBilling,
      ROUTE_PATHS.forbidden,
      ROUTE_PATHS.serverError,
      ROUTE_PATHS.notFound,
    ]);
  });

  it('declares the settings page as a protected route', () => {
    const settings = registry.items
      .flatMap((module) => module.routes)
      .find((route) => route.path === USER_ROUTE_PATHS.settings);

    expect(
      registry.items.find((module) => module.id === 'user.settings')?.routes.map(({ path }) => path)
    ).toEqual([USER_ROUTE_PATHS.settings]);
    expect(settings?.guard).toBe('protected');
    expect(settings?.meta?.titleKey).toBe('settings.title');
  });

  it('declares the eight coming-soon routes as protected shell routes', () => {
    const routes = registry.items.find((module) => module.id === 'app.shell')?.routes ?? [];
    const comingSoon = [
      ROUTE_PATHS.boards,
      ROUTE_PATHS.products,
      ROUTE_PATHS.orders,
      ROUTE_PATHS.contacts,
      ROUTE_PATHS.analytics,
      ROUTE_PATHS.settingsIntegrations,
      ROUTE_PATHS.settingsWebhooks,
      ROUTE_PATHS.settingsBilling,
    ];

    for (const path of comingSoon) {
      expect(routes.find((candidate) => candidate.path === path)?.guard).toBe('protected');
    }
  });

  it('carries the notifications shell slot from the notifications contract', () => {
    const notifications = registry.items.find(
      (module) => module.id === 'notifications.notifications'
    );

    expect(notifications?.routes).toEqual([]);
    expect(typeof notifications?.shell?.notifications).toBe('function');
    expect(
      registry.items.filter((module) => module.shell?.notifications !== undefined)
    ).toHaveLength(1);
  });

  it('declares the auth pages as public routes carrying their title metadata', () => {
    const auth = registry.items.find((module) => module.id === 'user.auth');

    expect(auth?.routes.map((route) => route.path)).toEqual([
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
    expect(auth?.routes.every((route) => route.guard === 'public')).toBe(true);
    expect(auth?.routes.map((route) => route.meta?.titleKey)).toEqual([
      'sign_up.title',
      'sign_in.title',
      'two_factor.title',
      'password_recovery.title',
      'password_reset.title',
      'auth.social.callback_title',
      'auth.social.link_title',
      'email_token.page_title.confirm_email',
      'email_token.page_title.confirm_email_change',
      'email_token.page_title.cancel_email_change',
    ]);
  });
});
