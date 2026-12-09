import { create } from 'zustand';

import type { AuthState } from '@auth/types/auth-store';

export const CLEARED_AUTH_STATE: AuthState = {
  user: null,
  loginLoading: false,
  loginError: null,
  registerLoading: false,
  registerError: null,
  twoFactorStatus: 'unknown',
  pendingSessionId: null,
  recoveryCodesRemaining: null,
};

const useAuthStore = create<AuthState>()(() => CLEARED_AUTH_STATE);

export default useAuthStore;
