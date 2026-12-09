import type { JSX } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import useRecoveryCodesBanner from '@auth/hooks/use-recovery-codes-banner';
import useSessionRedirectState from '@auth/hooks/use-session-redirect-state';
import type { ProtectedSessionContext } from '@vilnacrm/crm-platform/routes';
import sessionStore from '@vilnacrm/crm-platform/session';
import useSessionRefresh from '@vilnacrm/crm-platform/session/use-session-refresh';
import useSessionToken from '@vilnacrm/crm-platform/session/use-session-token';
import useSignOut from '@vilnacrm/crm-platform/session/use-sign-out';

export default function ProtectedRoute(): JSX.Element {
  const token = useSessionToken();
  const location = useLocation();
  const { signedOut, signOut } = useSignOut();
  const redirectState = useSessionRedirectState(token, signedOut);
  const banner = useRecoveryCodesBanner();
  useSessionRefresh();
  const outletContext: ProtectedSessionContext = {
    signOut,
    banner,
    session: sessionStore,
  };

  return token ? (
    <Outlet context={outletContext} />
  ) : (
    <Navigate to="/sign-in" replace state={{ from: location, ...redirectState }} />
  );
}
