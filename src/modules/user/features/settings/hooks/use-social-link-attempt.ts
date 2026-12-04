import { useEffect, useRef } from 'react';

import socialLinkChannelAdapter from '@/modules/user/lib/social-link/social-link-channel-adapter';
import socialLinkFlowSource from '@/modules/user/lib/social-link/social-link-flow-source';
import socialLinkWindowNavigator from '@/modules/user/lib/social-link/social-link-window-navigator';

import type {
  SocialLinkChangeOutcome,
  SocialLinkStartedOutcome,
  SocialLinkStartOutcome,
} from '../types/social-link/outcome';
import type {
  SocialLinkAction,
  SocialLinkDeps,
  SocialLinkFlight,
  SocialLinkRun,
  SocialLinkTarget,
} from '../types/social-link/social-links';

function leave(
  start: SocialLinkStartedOutcome,
  { controller, popup }: SocialLinkFlight
): SocialLinkStartOutcome {
  if (controller.signal.aborted || popup.closed) return { kind: 'failed', reason: 'cancelled' };
  socialLinkFlowSource.mark(popup);
  socialLinkWindowNavigator.leave(popup, start.authorizationUrl);
  return start;
}

function depart(start: SocialLinkStartOutcome, flight: SocialLinkFlight): SocialLinkStartOutcome {
  const departed = start.kind === 'started' ? leave(start, flight) : start;
  if (departed.kind !== 'started') flight.popup.close();
  return departed;
}

async function answerOf({ deps, id, flight }: SocialLinkRun): Promise<SocialLinkChangeOutcome> {
  const { controller, popup } = flight;
  const reply = await socialLinkChannelAdapter.next(id, controller.signal);
  popup.close();
  return reply === null ? { kind: 'aborted' } : deps.provider.returned(reply.result);
}

async function attempt(run: SocialLinkRun): Promise<SocialLinkChangeOutcome> {
  const { deps, id, flight } = run;
  const started = await deps.busy.hold(deps.provider.start(id, flight.controller.signal));
  const start = depart(started, flight);
  return start.kind === 'started' ? answerOf(run) : start;
}

function open(): SocialLinkFlight | null {
  const popup = socialLinkWindowNavigator.open();
  return popup === null ? null : { controller: new AbortController(), popup };
}

async function fly(
  deps: SocialLinkDeps,
  target: SocialLinkTarget,
  flight: SocialLinkFlight | null
): Promise<void> {
  const outcome: SocialLinkChangeOutcome =
    flight === null
      ? { kind: 'failed', reason: 'blocked' }
      : await attempt({ deps, id: target.id, flight });
  if (flight?.controller.signal.aborted !== true) {
    deps.settle({ target, intent: 'linked', outcome });
  }
}

export default function useSocialLinkAttempt(deps: SocialLinkDeps): SocialLinkAction {
  const current = useRef<SocialLinkFlight | null>(null);
  useEffect(
    () => (): void => current.current?.controller.abort(),
    // Stryker disable next-line ArrayDeclaration: equivalent, deps stay Object.is-equal
    []
  );

  return async (target: SocialLinkTarget): Promise<void> => {
    if (deps.busy.isHeld()) return;
    current.current?.controller.abort();
    current.current = open();
    await fly(deps, target, current.current);
  };
}
