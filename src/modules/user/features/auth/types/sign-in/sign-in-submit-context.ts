import type { SandboxDemoSignIn } from '@/modules/user/types/sandbox/sandbox-demo-session';
import type { TwoFactorStatusRecorder } from '@/modules/user/types/two-factor/two-factor-status';
import type { AuthProviderLoader } from '@auth/stores';
import type { AuthState, AuthStateWriter } from '@auth/types/auth-store';
import type { EarlierSession } from '@auth/types/earlier-session';
import type { PlatformSession } from '@vilnacrm/platform-module/session/types';

export interface SignInSubmitContext {
  readonly loader: AuthProviderLoader;
  readonly store: AuthStateWriter;
  readonly demoSession: SandboxDemoSignIn;
  readonly session: EarlierSession;
  readonly sessionStore: PlatformSession;
  readonly signedOut: AuthState;
  readonly twoFactorStatus: TwoFactorStatusRecorder;
}
