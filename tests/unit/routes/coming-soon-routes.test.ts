import loadIsolated from '@tests/unit/utils/isolated-module';
import type { AppRouteSet } from '@vilnacrm/platform-module/routes';

jest.mock('@/components/coming-soon', () => ({
  __esModule: true,
  default: function MockComingSoon(): null {
    return null;
  },
}));

const loadSet = (): Promise<AppRouteSet> =>
  loadIsolated(async () => (await import('@/routes/coming-soon-routes')).default);

const PATHS = [
  '/boards',
  '/products',
  '/orders',
  '/contacts',
  '/analytics',
  '/settings/integrations',
  '/settings/webhooks',
  '/settings/billing',
];

describe('shell coming-soon routes', () => {
  it('declares the eight coming-soon sections in order', async () => {
    const { items } = await loadSet();

    expect(items.map(({ path }) => path)).toEqual(PATHS);
  });

  it.each(PATHS)('declares %s as a protected route with no flag or meta', async (path) => {
    const { items } = await loadSet();

    expect(items.find((route) => route.path === path)).toEqual({
      path,
      guard: 'protected',
      load: expect.any(Function),
    });
  });

  it.each(PATHS)('loads the one shared coming-soon page for %s', async (path) => {
    const { items } = await loadSet();

    const loaded = await items.find((route) => route.path === path)?.load();

    expect(loaded?.default.name).toBe('MockComingSoon');
  });
});
