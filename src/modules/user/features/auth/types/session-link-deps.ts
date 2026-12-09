import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { AuthState, AuthStateWriter } from '@auth/types/auth-store';
import type { RejectableSession } from '@vilnacrm/crm-platform/routes';
import type { PlatformSession } from '@vilnacrm/crm-platform/session/types';

export interface SessionLinkDeps {
  readonly authStore: AuthStateWriter;
  readonly sessionStore: PlatformSession;
  readonly signedOut: AuthState;
  readonly errors: UserServiceErrorTransformer;
  readonly session: RejectableSession;
}
