import type { StoreApi } from 'zustand';

import observabilityCore from '../observability/observability-core';

import type {
  PlatformSession,
  SessionListener,
  SessionUnsubscribe,
} from './types/platform-session';
import type { SessionGrant } from './types/session-grant';
import type { SessionState } from './types/session-state';
import useSessionState, { SIGNED_OUT_SESSION } from './use-session-state';

export class SessionStore implements PlatformSession {
  constructor(private readonly state: StoreApi<SessionState>) {}

  public token(): string | null {
    return this.state.getState().token;
  }

  public refreshToken(): string | null {
    return this.state.getState().refreshToken;
  }

  public subscribe(listener: SessionListener): SessionUnsubscribe {
    return this.state.subscribe(listener);
  }

  public establish(grant: SessionGrant): void {
    const email = grant.email ?? this.state.getState().email;
    this.state.setState({ token: grant.token, refreshToken: grant.refreshToken, email }, true);
  }

  public end(): void {
    observabilityCore.clearUser();
    this.state.setState(SIGNED_OUT_SESSION, true);
  }

  public seed(token: string | null): void {
    this.state.setState({ ...SIGNED_OUT_SESSION, token }, true);
  }
}

const sessionStore: PlatformSession = new SessionStore(useSessionState);

export default sessionStore;
