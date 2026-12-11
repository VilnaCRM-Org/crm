import type { RouteModule } from '@vilnacrm/platform-module/routes';

const notificationsRoutes: RouteModule = {
  id: 'notifications.notifications',
  shell: {
    notifications: () =>
      import(
        /* webpackChunkName: "notifications-shell" */ '../components/notifications-shell-slot'
      ),
  },
  routes: [],
};

export default notificationsRoutes;
