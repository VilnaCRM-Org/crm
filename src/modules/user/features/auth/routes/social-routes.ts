import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { AppRouteSet } from '@vilnacrm/platform-module/routes';

const socialRoutes: AppRouteSet = {
  items: [
    {
      path: USER_ROUTE_PATHS.socialCallback,
      guard: 'public',
      load: () => import(/* webpackChunkName: "social-callback" */ './social-callback'),
      meta: { titleKey: 'auth.social.callback_title' },
    },
    {
      path: USER_ROUTE_PATHS.socialLinkReturn,
      guard: 'public',
      load: () => import(/* webpackChunkName: "social-link-return" */ './social-link-return'),
      meta: { titleKey: 'auth.social.link_title' },
    },
  ],
};

export default socialRoutes;
