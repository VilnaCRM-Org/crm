import { useEffect, useState } from 'react';

import ChunkRetryLoader from '@/lib/reliability/chunk-retry-loader';
import useAuthStore from '@auth/stores/use-auth-store';
import useAuthToken from '@auth/stores/use-auth-token';
import type { AuthState } from '@auth/types/auth-store';
import type { SessionRefreshLoaders } from '@auth/types/session/session-refresh-loaders';
import accessTokenExpiryParser from '@auth/utils/access-token-expiry-parser';
import SessionExpiryHandler from '@auth/utils/session-expiry-handler';

export default function useSessionRefresh(): void {
  const token = useAuthToken();
  const refreshToken = useAuthStore((state: AuthState) => state.refreshToken);
  const [loaders] = useState<SessionRefreshLoaders>(() => ({
    stores: new ChunkRetryLoader(() => import('@auth/stores')),
    tokens: new ChunkRetryLoader(() => import('@/modules/user/config/tokens')),
  }));

  useEffect(() => {
    if (token === null || refreshToken === null) return undefined;
    const handler = new SessionExpiryHandler({ loaders, expiry: accessTokenExpiryParser });
    handler.arm(token);
    return (): void => handler.cancel();
  }, [loaders, token, refreshToken]);
}
