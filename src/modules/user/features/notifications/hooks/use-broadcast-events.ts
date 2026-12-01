import { useEffect } from 'react';

import appConfigSource from '@/config/runtime/app-config-source';
import type { ShellChunkFailureHandler } from '@/routes/types/shell-slot';

import BroadcastEventClient from '../utils/broadcast-event-client';
import BroadcastEventParser from '../utils/broadcast-event-parser';

import useBroadcastRecorder from './use-broadcast-recorder';

export default function useBroadcastEvents(report: ShellChunkFailureHandler): number {
  const { received, receive } = useBroadcastRecorder(report);

  useEffect(() => {
    const base = appConfigSource.url('notificationEventsUrl');
    if (base === undefined) return undefined;
    return new BroadcastEventClient({ base, parser: new BroadcastEventParser(), receive }).open();
  }, [receive, report]);

  return received;
}
