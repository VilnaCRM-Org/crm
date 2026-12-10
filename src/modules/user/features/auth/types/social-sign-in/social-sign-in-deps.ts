import type { StoreApi } from 'zustand';

import type { TwoFactorStatusRecorder } from '@/modules/user/types/two-factor/two-factor-status';
import type { AuthState } from '@auth/types/auth-store';
import type { EarlierSession } from '@auth/types/earlier-session';
import type AuthSecuritySignals from '@auth/utils/auth-security-signals';
import type { PlatformSession } from '@vilnacrm/platform-module/session/types';

export interface SocialSignInDeps {
  readonly authState: StoreApi<AuthState>;
  readonly securitySignals: AuthSecuritySignals;
  readonly session: EarlierSession;
  readonly sessionStore: PlatformSession;
  readonly signedOut: AuthState;
  readonly twoFactorStatus: TwoFactorStatusRecorder;
}
