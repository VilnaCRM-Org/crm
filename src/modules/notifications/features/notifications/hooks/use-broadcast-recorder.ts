import { useCallback, useState } from 'react';

import type { ShellChunkFailureHandler } from '@vilnacrm/platform-module/routes';

import type { BroadcastEventReceiver, BroadcastRecorder } from '../types/broadcast-event';

import useNotificationRepository from './use-notification-repository';

export default function useBroadcastRecorder(report: ShellChunkFailureHandler): BroadcastRecorder {
  const repository = useNotificationRepository();
  const [received, setReceived] = useState(0);
  const receive = useCallback<BroadcastEventReceiver>(
    (draft) => {
      repository.record({ items: [draft] }).then(
        () => setReceived((count) => count + 1),
        (error: unknown) => report('app-shell:notifications-record', error)
      );
    },
    [repository, report]
  );

  return { received, receive };
}
