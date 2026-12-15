import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import useAuthStore from '@auth/stores/use-auth-store';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

function onPendingChange(
  before: boolean | null,
  pending: boolean,
  goToChallenge: () => void
): void {
  if (before === null) {
    if (pending) useAuthStore.setState({ pendingSessionId: null });
    return;
  }
  if (pending && !before) goToChallenge();
}

export default function useTwoFactorRedirect(): void {
  const navigate = useNavigate();
  const from = (useLocation().state as RedirectNavigationState | null)?.from;
  const pending = useAuthStore((state) => state.pendingSessionId !== null);
  const previous = useRef<boolean | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = pending;
    onPendingChange(before, pending, () =>
      navigate(USER_ROUTE_PATHS.twoFactorChallenge, { state: from === undefined ? {} : { from } })
    );
  }, [pending, navigate, from]);
}
