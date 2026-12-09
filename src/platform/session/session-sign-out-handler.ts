import observabilityCore from '../lib/observability/observability-core';

import sessionRenewalProvider, { type SessionRenewalProvider } from './session-renewal-provider';
import sessionStore from './session-store';
import type { PlatformSession } from './types/platform-session';

export class SessionSignOutHandler {
  constructor(
    private readonly session: PlatformSession,
    private readonly renewal: SessionRenewalProvider
  ) {}

  public async run(): Promise<void> {
    const token = this.session.token();
    if (token !== null) {
      await this.renewal.signOut(token).catch((error: unknown) => {
        observabilityCore.captureError(error, { source: 'session:sign-out' });
      });
    }
    this.session.end('signed-out');
  }
}

const sessionSignOutHandler = new SessionSignOutHandler(sessionStore, sessionRenewalProvider);

export default sessionSignOutHandler;
