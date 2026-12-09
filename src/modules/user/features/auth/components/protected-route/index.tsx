import type { JSX } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import useRecoveryCodesBanner from '@auth/hooks/use-recovery-codes-banner';
import useSessionRedirectState from '@auth/hooks/use-session-redirect-state';
import useSessionRefresh from '@auth/hooks/use-session-refresh';
import sessionRenewalLoader from '@auth/stores/session-renewal-loader';
import useAuthStore from '@auth/stores/use-auth-store';
import useSignOut from '@auth/stores/use-sign-out';
import type { AuthState, AuthStatePatch } from '@auth/types/auth-store';
import type { ProtectedSessionContext, TwoFactorStatus } from '@vilnacrm/crm-platform/routes';
import useSessionToken from '@vilnacrm/crm-platform/session/use-session-token';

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
    session: sessionRenewalLoader,
  };

  return token ? (
    <Outlet context={outletContext} />
  ) : (
    <Navigate to="/sign-in" replace state={{ from: location, ...redirectState }} />
  );
}
