import { useEffect, useState } from 'react';

import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import type {
  NotificationOutletState,
  NotificationRecordedPatch,
} from '@vilnacrm/platform-module/notifications/types';
import type { ShellChunkFailureHandler } from '@vilnacrm/platform-module/routes';

import type { NotificationRecordDraftSet } from '../types/notification-record';

import useNotificationRepository from './use-notification-repository';

function draftsOf({ raised }: NotificationOutletState): NotificationRecordDraftSet {
  return {
    items: raised.items.map((item) => ({
      kind: item.kind,
      messageKey: item.messageKey,
      messageValues: item.messageValues,
      createdAt: item.raisedAt,
    })),
  };
}

function followRaises(record: (drafts: NotificationRecordDraftSet) => void): () => void {
  const follow = (state: NotificationOutletState): void => {
    if (state.revision === state.recorded || state.raised.items.length === 0) return;
    const patch: NotificationRecordedPatch = { recorded: state.revision };
    useNotificationOutletStore.setState(patch);
    record(draftsOf(state));
  };
  follow(useNotificationOutletStore.getState());

  return useNotificationOutletStore.subscribe(follow);
}

export default function useNotificationRecorder(report: ShellChunkFailureHandler): number {
  const repository = useNotificationRepository();
  const [settled, setSettled] = useState(0);

  useEffect(
    () =>
      followRaises((drafts) => {
        repository.record(drafts).then(
          () => setSettled((count) => count + 1),
          (error: unknown) => report('app-shell:notifications-record', error)
        );
      }),
    [repository, report]
  );

  return settled;
}
