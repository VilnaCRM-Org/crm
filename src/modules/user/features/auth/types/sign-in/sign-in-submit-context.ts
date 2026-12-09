import type { SandboxDemoSessionProvider } from '@/config/env/sandbox-demo-session-provider';
import type { AuthProviderLoader } from '@auth/stores';
import type { AuthState, AuthStateWriter } from '@auth/types/auth-store';
import type { EarlierSession } from '@auth/types/earlier-session';
import type { PlatformSession } from '@vilnacrm/crm-platform/session/types';

export interface SignInSubmitContext {
  readonly loader: AuthProviderLoader;
  readonly store: AuthStateWriter;
  readonly demoSession: SandboxDemoSessionProvider;
  readonly session: EarlierSession;
  readonly sessionStore: PlatformSession;
  readonly signedOut: AuthState;
}
