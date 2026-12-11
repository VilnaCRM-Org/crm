import type { AppRouteSet } from '@vilnacrm/platform-module/routes';

import ROUTE_PATHS from './route-paths';

const comingSoonRoutes: AppRouteSet = {
  items: [
    {
      path: ROUTE_PATHS.boards,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.products,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.orders,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.contacts,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.analytics,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.settingsIntegrations,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.settingsWebhooks,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
    {
      path: ROUTE_PATHS.settingsBilling,
      guard: 'protected',
      load: () => import(/* webpackChunkName: "coming-soon" */ '@/components/coming-soon'),
    },
  ],
};

export default comingSoonRoutes;
