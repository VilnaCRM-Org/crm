import { useEffect } from 'react';

import sessionStore from '../stores/session-store';
import accessTokenExpiryParser from '../transformers/access-token-expiry-parser';
import SessionExpiryHandler from '../utils/session-expiry-handler';
import sessionRenewalProvider from '../utils/session-renewal-provider';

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
