import type { StoreApi } from 'zustand';

import type { SandboxDemoSessionProvider } from '@/config/env/sandbox-demo-session-provider';
import type UserServiceErrorTransformer from '@/modules/user/transformers';
import type { AuthState } from '@auth/types/auth-store';
import type { RejectableSession } from '@vilnacrm/crm-platform/routes';
import type { ObservabilityService } from '@vilnacrm/crm-platform/types/observability';

export interface SessionLinkDeps {
  readonly authStore: StoreApi<AuthState>;
  readonly signedOut: AuthState;
  readonly sandboxDemoSession: SandboxDemoSessionProvider;
  readonly observability: ObservabilityService;
  readonly errors: UserServiceErrorTransformer;
  readonly session: RejectableSession;
}
