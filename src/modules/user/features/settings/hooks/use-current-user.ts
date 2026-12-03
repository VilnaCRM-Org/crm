import { useEffect, useMemo, useState } from 'react';
import { useLocation, useOutletContext } from 'react-router';

import type { ProtectedSessionContext } from '@/routes/types/protected-outlet-context';

import useCurrentUserOverrideStore from '../stores/use-current-user-override-store';
import type {
  CurrentUserOverlay,
  CurrentUserRead,
  CurrentUserSettlement,
  CurrentUserState,
} from '../types/hooks/use-current-user';
import currentUserSource from '../utils/current-user-source';

const PENDING: CurrentUserState = { status: 'pending', identity: null };

const FAILED: CurrentUserState = { status: 'failed', identity: null };

const INITIAL_READ: CurrentUserRead = { state: PENDING, revision: 0 };

const settle = ({ outcome, previous, revision }: CurrentUserSettlement): CurrentUserRead => {
  if (outcome.kind === 'ok') {
    return { state: { status: 'ready', identity: outcome.identity }, revision };
  }

  if (outcome.reason === 'session_ended') return { state: PENDING, revision };

  return previous.state.status === 'ready' ? previous : { state: FAILED, revision };
};

const overlay = ({ read, published }: CurrentUserOverlay): CurrentUserState => {
  const { state } = read;
  const { override } = published;
  const stale = published.revision <= read.revision;
  if (stale || state.identity === null || override?.userId !== state.identity.id) return state;

  return { ...state, identity: currentUserSource.identify(override) };
};

export default function useCurrentUser(): CurrentUserState {
  const { session } = useOutletContext<ProtectedSessionContext>();
  const { pathname } = useLocation();
  const [read, setRead] = useState(INITIAL_READ);
  const published = useCurrentUserOverrideStore();

  useEffect(() => {
    const controller = new AbortController();
    const started = useCurrentUserOverrideStore.getState().revision;
    void currentUserSource.read(session, controller.signal).then((outcome) => {
      if (!controller.signal.aborted) {
        setRead((previous) => settle({ outcome, previous, revision: started }));
      }
    });

    return (): void => controller.abort();
  }, [session, pathname]);

  return useMemo(() => overlay({ read, published }), [read, published]);
}
