import notificationsRoutes from '@/modules/notifications/features/notifications/routes';
import settingsRoutes from '@/modules/user/features/settings/routes';
import authRoutes from '@auth/routes';
import type { RouteModuleRegistry } from '@vilnacrm/crm-platform/routes';

import appRoutes from './app-routes';

const routeModules: RouteModuleRegistry = {
  items: [appRoutes, authRoutes, settingsRoutes, notificationsRoutes],
};

export default routeModules;
