import type { JSX } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { PLATFORM_ROUTE_PATHS, type ProtectedSessionContext } from '@vilnacrm/crm-platform/routes';
import sessionStore from '@vilnacrm/crm-platform/session';
import useSessionRedirectState from '@vilnacrm/crm-platform/session/use-session-redirect-state';
import useSessionRefresh from '@vilnacrm/crm-platform/session/use-session-refresh';
import useSessionToken from '@vilnacrm/crm-platform/session/use-session-token';
import useSignOut from '@vilnacrm/crm-platform/session/use-sign-out';

export default function ProtectedRoute(): JSX.Element {
  const token = useSessionToken();
  const location = useLocation();
  const { signedOut, signOut } = useSignOut();
  const redirectState = useSessionRedirectState(token, signedOut);
  useSessionRefresh();
  const outletContext: ProtectedSessionContext = {
    signOut,
    session: sessionStore,
  };

  return token ? (
    <Outlet context={outletContext} />
  ) : (
    <Navigate
      to={PLATFORM_ROUTE_PATHS.signIn}
      replace
      state={{ from: location, ...redirectState }}
    />
  );
}
