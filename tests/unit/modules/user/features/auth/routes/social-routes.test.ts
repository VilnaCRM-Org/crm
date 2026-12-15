import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import loadIsolated from '@tests/unit/utils/isolated-module';
import type { AppRouteSet } from '@vilnacrm/platform-module/routes';

jest.mock('@auth/routes/social-callback', () => ({
  __esModule: true,
  default: function MockSocialCallback(): null {
    return null;
  },
}));

jest.mock('@auth/routes/social-link-return', () => ({
  __esModule: true,
  default: function MockSocialLinkReturn(): null {
    return null;
  },
}));

const loadSet = (): Promise<AppRouteSet> =>
  loadIsolated(async () => (await import('@auth/routes/social-routes')).default);

describe('auth social routes', () => {
  it('declares the social callback and link return routes as public, titled pages', async () => {
    const { items } = await loadSet();

    expect(items).toEqual([
      {
        path: USER_ROUTE_PATHS.socialCallback,
        guard: 'public',
        load: expect.any(Function),
        meta: { titleKey: 'auth.social.callback_title' },
      },
      {
        path: USER_ROUTE_PATHS.socialLinkReturn,
        guard: 'public',
        load: expect.any(Function),
        meta: { titleKey: 'auth.social.link_title' },
      },
    ]);
  });

  it.each([
    [USER_ROUTE_PATHS.socialCallback, 'MockSocialCallback'],
    [USER_ROUTE_PATHS.socialLinkReturn, 'MockSocialLinkReturn'],
  ])('loads the page module of %s lazily', async (path, name) => {
    const { items } = await loadSet();

    const loaded = await items.find((route) => route.path === path)?.load();

    expect(loaded?.default.name).toBe(name);
  });
});
