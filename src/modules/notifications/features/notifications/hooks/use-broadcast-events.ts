import { useEffect } from 'react';

import type { ShellChunkFailureHandler } from '@vilnacrm/platform-module/routes';
import appConfigSource from '@vilnacrm/platform-module/runtime-config';

import type { BroadcastRefusalReceiver } from '../types/broadcast-subscription';
import BroadcastEventClient from '../utils/broadcast-event-client';
import BroadcastEventParser from '../utils/broadcast-event-parser';
import BroadcastRefusalSignal from '../utils/broadcast-refusal-signal';
import BroadcastResultParser from '../utils/broadcast-result-parser';
import BroadcastSubscriptionUrl from '../utils/broadcast-subscription-url';

import useBroadcastRecorder from './use-broadcast-recorder';

export default function useBroadcastEvents(report: ShellChunkFailureHandler): number {
  const { received, receive } = useBroadcastRecorder(report);

  useEffect(() => {
    const base = appConfigSource.url('notificationEventsUrl');
    if (base === undefined) return undefined;
    const events = new BroadcastEventParser();
    const refuse: BroadcastRefusalReceiver = (refusal) =>
      report('app-shell:notifications-subscription', new BroadcastRefusalSignal(refusal));
    const address = new BroadcastSubscriptionUrl({ base, type: events.type });
    const results = new BroadcastResultParser(events);
    return new BroadcastEventClient({ address, results, receive, refuse }).open();
  }, [receive, report]);

  return received;
}
