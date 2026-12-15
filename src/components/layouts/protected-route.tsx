import type { JSX } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import {
  PLATFORM_ROUTE_PATHS,
  type ProtectedSessionContext,
} from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';
import useSessionRedirectState from '@vilnacrm/platform-module/session/use-session-redirect-state';
import useSessionRefresh from '@vilnacrm/platform-module/session/use-session-refresh';
import useSessionToken from '@vilnacrm/platform-module/session/use-session-token';
import useSignOut from '@vilnacrm/platform-module/session/use-sign-out';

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
