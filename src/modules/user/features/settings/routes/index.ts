import ROUTE_PATHS from '@/routes/route-paths';
import type { RouteModule } from '@/routes/types/route-module';
import containerProvider from '@vilnacrm/crm-platform/di/container';

const settingsRoutes: RouteModule = {
  id: 'user.settings',
  shell: {
    userMenu: () =>
      import(/* webpackChunkName: "user-menu" */ '../components/user-menu/user-menu-slot'),
  },
  routes: [
    {
      path: ROUTE_PATHS.settings,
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
