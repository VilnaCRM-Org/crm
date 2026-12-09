import { useEffect } from 'react';

import accessTokenExpiryParser from './access-token-expiry-parser';
import SessionExpiryHandler from './session-expiry-handler';
import sessionRenewalProvider from './session-renewal-provider';
import sessionStore from './session-store';
import useSessionToken from './use-session-token';

export default function useSessionRefresh(): void {
  const token = useSessionToken();

  useEffect(() => {
    if (token === null || sessionStore.refreshToken() === null) return undefined;
    const handler = new SessionExpiryHandler({
      session: sessionRenewalProvider,
      expiry: accessTokenExpiryParser,
    });
    handler.arm(token);
    return (): void => handler.cancel();
  }, [token]);
}
