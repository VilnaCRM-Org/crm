import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { AuthState, AuthStateWriter } from '@auth/types/auth-store';
import type { RejectableSession } from '@vilnacrm/platform-module/routes';
import type { PlatformSession } from '@vilnacrm/platform-module/session/types';

export interface SessionLinkDeps {
  readonly authStore: AuthStateWriter;
  readonly sessionStore: PlatformSession;
  readonly signedOut: AuthState;
  readonly errors: UserServiceErrorTransformer;
  readonly session: RejectableSession;
}
