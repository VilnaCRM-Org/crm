import type { Decorator } from '@storybook/react-webpack5';
import { type JSX, useEffect, useState } from 'react';

import i18n from '@/i18n';
import OutletActions from '@vilnacrm/platform-module/notifications/notification-outlet-actions';
import type { NotificationDraftSet } from '@vilnacrm/platform-module/notifications/types';
import type { NotificationClock } from '@vilnacrm/platform-module/notifications/types';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import type { NotificationRecordSet } from '@/modules/notifications/features/notifications';
import { NotificationRepositoryContext } from '@/modules/notifications/features/notifications/hooks/use-notification-repository';
import {
  InMemoryNotificationRepository,
  NOTIFICATION_SEED,
} from '@/modules/notifications/features/notifications/repositories/in-memory-notification-repository';

export const SEEDED_HISTORY: NotificationRecordSet = NOTIFICATION_SEED;

export const READ_HISTORY: NotificationRecordSet = {
  items: NOTIFICATION_SEED.items.map((record) => ({ ...record, read: true })),
};

const STORY_INSTANT = Date.parse('2026-11-11T10:30:00Z');

export const storyClock: NotificationClock = () => STORY_INSTANT;

export function withRaisedNotifications(
  drafts: NotificationDraftSet,
  clock: NotificationClock = () => Date.now()
): Decorator {
  return function RaisedNotificationsDecorator(Story): JSX.Element {
    useEffect(() => {
      const store = useNotificationOutletStore;
      store.setState({ ...store.getInitialState(), focus: store.getState().focus }, true);
      const actions = new OutletActions(store, clock);
      actions.raise(drafts, (key) => i18n.t(key));

      return (): void => store.setState(store.getInitialState(), true);
    }, []);
    return <Story />;
  };
}

export function withFreshNotificationRepository(seed?: NotificationRecordSet): Decorator {
  return function FreshNotificationRepositoryDecorator(Story): JSX.Element {
    const [repository] = useState(
      () => new InMemoryNotificationRepository(seed ?? NOTIFICATION_SEED)
    );
    return (
      <NotificationRepositoryContext.Provider value={repository}>
        <Story />
      </NotificationRepositoryContext.Provider>
    );
  };
}
