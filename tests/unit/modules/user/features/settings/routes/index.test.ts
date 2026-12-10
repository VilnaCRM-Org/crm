import loadIsolated from '@tests/unit/utils/isolated-module';
import type { RouteModule } from '@vilnacrm/platform-module/routes';

jest.mock('@/modules/user/features/settings/routes/user-profile', () => ({
  __esModule: true,
  default: function MockUserProfile(): null {
    return null;
  },
}));

jest.mock('@/modules/user/features/settings/components/user-menu/user-menu-slot', () => ({
  __esModule: true,
  default: function MockUserMenuSlot(): null {
    return null;
  },
}));

const shellLoad = jest.fn<Promise<unknown>, [string]>();

jest.mock('@vilnacrm/platform-module/di/container', () => ({
  __esModule: true,
  default: { load: (name: string): Promise<unknown> => shellLoad(name) },
}));

interface LoadedContract {
  readonly settingsRoutes: RouteModule;
  readonly settingsPath: string;
}

const loadContract = (): Promise<LoadedContract> =>
  loadIsolated(async () => ({
    settingsRoutes: (await import('@/modules/user/features/settings/routes')).default,
    settingsPath: (await import('@/modules/user/lib/route-paths')).default.settings,
  }));

describe('settings route contract', () => {
  it('registers user.settings with /settings as its only route', async () => {
    const { settingsRoutes } = await loadContract();

    expect(settingsRoutes.id).toBe('user.settings');
    expect(settingsRoutes.routes.map(({ path }) => path)).toEqual(['/settings']);
  });

  it('declares /settings as an always-registered protected route', async () => {
    const { settingsRoutes, settingsPath } = await loadContract();
    const [route] = settingsRoutes.routes;

    expect(settingsPath).toBe('/settings');
    expect(route).toEqual({
      path: '/settings',
      guard: 'protected',
      load: expect.any(Function),
      meta: { titleKey: 'settings.title' },
    });
  });

  it('lazy-loads the user-profile page module', async () => {
    shellLoad.mockResolvedValueOnce(undefined);
    const { settingsRoutes } = await loadContract();
    const [route] = settingsRoutes.routes;

    const loaded = await route?.load();

    expect(loaded?.default).toEqual(expect.any(Function));
    expect(loaded?.default.name).toBe('MockUserProfile');
  });

  it('settles the page only after the shell container has loaded', async () => {
    let releaseShell: (value: unknown) => void = () => undefined;
    shellLoad.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseShell = resolve;
      })
    );
    const { settingsRoutes } = await loadContract();
    const [route] = settingsRoutes.routes;
    let settled = false;

    const page = route?.load().then((loaded) => {
      settled = true;
      return loaded;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(shellLoad).toHaveBeenLastCalledWith('shell');
    expect(settled).toBe(false);
    releaseShell(undefined);
    expect((await page)?.default.name).toBe('MockUserProfile');
  });

  it('rejects the page load when the shell container fails to load', async () => {
    const failure = new Error('shell registrars failed');
    shellLoad.mockRejectedValueOnce(failure);
    const { settingsRoutes } = await loadContract();
    const [route] = settingsRoutes.routes;

    await expect(route?.load()).rejects.toBe(failure);
  });

  it('declares the user menu slot as a lazy loader of the user-menu-slot module', async () => {
    const { settingsRoutes } = await loadContract();
    const userMenu = settingsRoutes.shell?.userMenu;

    const loaded = await userMenu?.();

    expect(Object.keys(settingsRoutes.shell ?? {})).toEqual(['userMenu']);
    expect(loaded?.default.name).toBe('MockUserMenuSlot');
  });
});
