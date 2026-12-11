import { create } from 'zustand';

import type { SessionState } from '../types/session-state';

export const SIGNED_OUT_SESSION: SessionState = { token: null, refreshToken: null, email: '' };

const useSessionState = create<SessionState>()(() => SIGNED_OUT_SESSION);

export default useSessionState;
