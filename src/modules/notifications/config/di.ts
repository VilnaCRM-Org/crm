import type { DependencyContainer } from 'tsyringe';

import type { ModuleRegistrar } from '@vilnacrm/platform-module/di/types';

import type { NotificationRepository } from '../features/notifications';
import { inMemoryNotificationRepository } from '../features/notifications/repositories';

import NOTIFICATION_TOKENS from './tokens';

class NotificationsRegistrar implements ModuleRegistrar {
  public register(container: DependencyContainer): void {
    container.register<NotificationRepository>(NOTIFICATION_TOKENS.NotificationRepository, {
      useValue: inMemoryNotificationRepository,
    });
  }
}

export default new NotificationsRegistrar();
