import { create } from 'zustand';

import type { AuthState } from '@auth/types/auth-store';
import sessionStore from '@vilnacrm/crm-platform/session';

import SessionEndHandler from './session-end-handler';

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

new SessionEndHandler(sessionStore, useAuthStore, CLEARED_AUTH_STATE).attach();

export default useAuthStore;
