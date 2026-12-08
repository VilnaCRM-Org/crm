import ROUTE_PATHS from '@/routes/route-paths';
import type { RouteModule } from '@/routes/types/route-module';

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
      load: () => import(/* webpackChunkName: "settings" */ './user-profile'),
      meta: { titleKey: 'settings.title' },
    },
  ],
};

export default settingsRoutes;
