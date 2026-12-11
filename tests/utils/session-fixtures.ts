import type { SessionRenewal, SessionState } from '@vilnacrm/platform-module/session/types';

export const SIGNED_OUT_SESSION: SessionState = { token: null, refreshToken: null, email: '' };

export const NO_SESSION_RENEWAL: SessionRenewal = {
  provide: () => undefined,
  refresh: () => Promise.resolve('refused'),
  rejected: () => Promise.resolve('refused'),
  signOut: () => Promise.resolve(),
};
