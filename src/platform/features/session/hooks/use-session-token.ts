import type { SessionState } from '../types/session-state';

import useSessionState from './use-session-state';

export default function useSessionToken(): string | null {
  return useSessionState((state: SessionState): string | null => state.token);
}
