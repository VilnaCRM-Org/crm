import type { EarlierSession } from '@auth/types/earlier-session';
import sessionStore from '@vilnacrm/platform-module/session';

import useAuthStore, { CLEARED_AUTH_STATE } from './use-auth-store';

class AuthSessionProvider implements EarlierSession {
  public token(): string | null {
    return sessionStore.token();
  }

  public signOut(): void {
    sessionStore.end('signed-out');
    useAuthStore.setState(CLEARED_AUTH_STATE);
  }
}

const authSessionProvider = new AuthSessionProvider();

export default authSessionProvider;
