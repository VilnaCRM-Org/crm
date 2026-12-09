import type { JSX } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import useRecoveryCodesBanner from '@auth/hooks/use-recovery-codes-banner';
import useSessionRedirectState from '@auth/hooks/use-session-redirect-state';
import useAuthStore from '@auth/stores/use-auth-store';
import type { AuthState, AuthStatePatch } from '@auth/types/auth-store';
import type { ProtectedSessionContext, TwoFactorStatus } from '@vilnacrm/crm-platform/routes';
import sessionStore from '@vilnacrm/crm-platform/session';
import useSessionRefresh from '@vilnacrm/crm-platform/session/use-session-refresh';
import useSessionToken from '@vilnacrm/crm-platform/session/use-session-token';
import useSignOut from '@vilnacrm/crm-platform/session/use-sign-out';

const setTwoFactorStatus = (twoFactorStatus: TwoFactorStatus): void => {
  const patch: AuthStatePatch = { twoFactorStatus };
  useAuthStore.setState(patch);
};

export default function ProtectedRoute(): JSX.Element {
  const token = useSessionToken();
  const twoFactorStatus = useAuthStore((state: AuthState) => state.twoFactorStatus);
  const location = useLocation();
  const { signedOut, signOut } = useSignOut();
  const redirectState = useSessionRedirectState(token, signedOut);
  const banner = useRecoveryCodesBanner();
  useSessionRefresh();
  const outletContext: ProtectedSessionContext = {
    signOut,
    twoFactorStatus,
    setTwoFactorStatus,
    banner,
    session: sessionStore,
  };

  return token ? (
    <Outlet context={outletContext} />
  ) : (
    <Navigate to="/sign-in" replace state={{ from: location, ...redirectState }} />
  );
}
