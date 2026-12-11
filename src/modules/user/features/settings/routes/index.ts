import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import containerProvider from '@vilnacrm/platform-module/di/container';
import type { RouteModule } from '@vilnacrm/platform-module/routes';

const settingsRoutes: RouteModule = {
  id: 'user.settings',
  shell: {
    userMenu: () =>
      import(/* webpackChunkName: "user-menu" */ '../components/user-menu/user-menu-slot'),
  },
  routes: [
    {
      path: USER_ROUTE_PATHS.settings,
      guard: 'protected',
      load: () =>
        Promise.all([
          containerProvider.load('shell'),
          import(/* webpackChunkName: "settings" */ './user-profile'),
        ]).then(([, page]) => page),
      meta: { titleKey: 'settings.title' },
    },
  ],
};

export default settingsRoutes;
