import loadIsolated from '@tests/unit/utils/isolated-module';

describe('platform routes barrel', () => {
  it('exports PLATFORM_ROUTE_PATHS with the shell links the platform owns', async () => {
    const { PLATFORM_ROUTE_PATHS } = await loadIsolated(
      async () => import('@vilnacrm/platform-module/routes')
    );

    expect(PLATFORM_ROUTE_PATHS).toStrictEqual({
      home: '/',
      signIn: '/sign-in',
      settings: '/settings',
    });
  });

  it('re-exports the same object the platform route-path module defines', async () => {
    const [barrel, paths] = await loadIsolated(async () =>
      Promise.all([
        import('@vilnacrm/platform-module/routes'),
        import('@/platform/lib/routing/platform-route-paths'),
      ])
    );

    expect(barrel.PLATFORM_ROUTE_PATHS).toBe(paths.default);
  });
});
