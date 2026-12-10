import { useLocation, useNavigate } from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

export default function useChallengeBack(): () => void {
  const navigate = useNavigate();
  const from = (useLocation().state as RedirectNavigationState | null)?.from;
  return (): void => {
    void navigate(USER_ROUTE_PATHS.signIn, {
      state: from === undefined ? { focusMain: true } : { from, focusMain: true },
    });
  };
}
