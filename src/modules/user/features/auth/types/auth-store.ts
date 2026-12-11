import type { SignUpDto } from '@/modules/user/types/user/sign-up-dto';

import type { SafeUserInfo } from './api-responses';
import type { AuthError } from './auth-error';

export interface AuthState {
  user: SafeUserInfo | null;
  loginLoading: boolean;
  loginError: AuthError | null;
  registerLoading: boolean;
  registerError: AuthError | null;
  pendingSessionId: string | null;
  recoveryCodesRemaining: number | null;
}

export type AuthStatePatch = Partial<AuthState>;

export interface AuthStateWriter {
  setState(patch: AuthStatePatch): void;
}

export interface AuthActions {
  registerUser: (credentials: SignUpDto, signal?: AbortSignal) => Promise<void>;
  reset: () => void;
  resetRegistration: () => void;
  clearLoginError: () => void;
}

export type AuthStore = AuthState & AuthActions;
