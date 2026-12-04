import { useEffect } from 'react';

import sessionRenewalLoader from '@auth/stores/session-renewal-loader';
import useAuthStore from '@auth/stores/use-auth-store';
import useAuthToken from '@auth/stores/use-auth-token';
import type { AuthState } from '@auth/types/auth-store';
import accessTokenExpiryParser from '@auth/utils/access-token-expiry-parser';
import SessionExpiryHandler from '@auth/utils/session-expiry-handler';

export default function useSessionRefresh(): void {
  const token = useAuthToken();
  const refreshToken = useAuthStore((state: AuthState) => state.refreshToken);

  useEffect(() => {
    if (token === null || refreshToken === null) return undefined;
    const handler = new SessionExpiryHandler({
      session: sessionRenewalLoader,
      expiry: accessTokenExpiryParser,
    });
    handler.arm(token);
    return (): void => handler.cancel();
  }, [token, refreshToken]);
}
