import sandboxDemoSessionProvider from '@/config/env/sandbox-demo-session-provider';
import type { EarlierSession } from '@auth/types/earlier-session';
import sessionStore from '@vilnacrm/crm-platform/session';

import useAuthStore, { CLEARED_AUTH_STATE } from './use-auth-store';

class AuthSessionProvider implements EarlierSession {
  public token(): string | null {
    return sessionStore.token();
  }

  public signOut(): void {
    sandboxDemoSessionProvider.signOut();
    sessionStore.end('signed-out');
    useAuthStore.setState(CLEARED_AUTH_STATE);
  }
}

const authSessionProvider = new AuthSessionProvider();

export default authSessionProvider;
