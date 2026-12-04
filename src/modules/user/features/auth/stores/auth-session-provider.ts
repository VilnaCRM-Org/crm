import sandboxDemoSessionProvider from '@/config/env/sandbox-demo-session-provider';
import observabilityCore from '@/services/observability/observability-core';
import type { EarlierSession } from '@auth/types/earlier-session';

import useAuthStore, { CLEARED_AUTH_STATE } from './use-auth-store';

class AuthSessionProvider implements EarlierSession {
  public token(): string | null {
    return useAuthStore.getState().token;
  }

  public signOut(): void {
    observabilityCore.clearUser();
    sandboxDemoSessionProvider.signOut();
    useAuthStore.setState(CLEARED_AUTH_STATE);
  }
}

const authSessionProvider = new AuthSessionProvider();

export default authSessionProvider;
