import { useEffect } from 'react';

import sessionRenewalLoader from '@auth/stores/session-renewal-loader';
import accessTokenExpiryParser from '@auth/utils/access-token-expiry-parser';
import SessionExpiryHandler from '@auth/utils/session-expiry-handler';
import sessionStore from '@vilnacrm/crm-platform/session';
import useSessionToken from '@vilnacrm/crm-platform/session/use-session-token';

export default function useSessionRefresh(): void {
  const token = useSessionToken();

  useEffect(() => {
    if (token === null || sessionStore.refreshToken() === null) return undefined;
    const handler = new SessionExpiryHandler({
      session: sessionRenewalLoader,
      expiry: accessTokenExpiryParser,
    });
    handler.arm(token);
    return (): void => handler.cancel();
  }, [token]);
}
