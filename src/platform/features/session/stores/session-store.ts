import type { StoreApi } from 'zustand';

import observabilityCore from '../../../lib/observability/observability-core';
import type { SessionRejection } from '../../../types/routing/protected-outlet-context';
import useSessionState, { SIGNED_OUT_SESSION } from '../hooks/use-session-state';
import type {
  PlatformSession,
  SessionListener,
  SessionUnsubscribe,
} from '../types/platform-session';
import type { SessionGrant } from '../types/session-grant';
import type { SessionRenewal } from '../types/session-renewal';
import type { SessionRenewer } from '../types/session-renewer';
import type { SessionState } from '../types/session-state';
import sandboxDemoRestoreSource, {
  type SandboxDemoRestoreSource,
} from '../utils/sandbox-demo-restore-source';
import sessionRenewalProvider from '../utils/session-renewal-provider';

export class SessionStore implements PlatformSession {
  constructor(
    private readonly state: StoreApi<SessionState>,
    private readonly renewal: SessionRenewal,
    private readonly demo: SandboxDemoRestoreSource
  ) {}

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
    this.demo.forget();
    observabilityCore.clearUser();
    this.state.setState(SIGNED_OUT_SESSION, true);
  }

  public seed(token: string | null): void {
    this.state.setState({ ...SIGNED_OUT_SESSION, token }, true);
  }

  public provide(renewer: SessionRenewer): void {
    this.renewal.provide(renewer);
  }

  public rejected(token: string | null): Promise<SessionRejection> {
    return this.renewal.rejected(token, this.token());
  }
}

const sessionStore: PlatformSession = new SessionStore(
  useSessionState,
  sessionRenewalProvider,
  sandboxDemoRestoreSource
);

export default sessionStore;
