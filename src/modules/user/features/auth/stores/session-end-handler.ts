import type { AuthState, AuthStateWriter } from '@auth/types/auth-store';
import type { PlatformSession, SessionUnsubscribe } from '@vilnacrm/platform-module/session/types';

export default class SessionEndHandler {
  private held: string | null;

  constructor(
    private readonly session: PlatformSession,
    private readonly store: AuthStateWriter,
    private readonly signedOut: AuthState
  ) {
    this.held = session.token();
  }

  public attach(): SessionUnsubscribe {
    return this.session.subscribe(() => this.handle());
  }

  private handle(): void {
    const token = this.session.token();
    if (this.held !== null && token === null) this.store.setState(this.signedOut);
    this.held = token;
  }
}
