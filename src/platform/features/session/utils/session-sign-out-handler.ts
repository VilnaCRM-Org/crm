import observabilityCore from '../../../lib/observability/observability-core';
import sessionStore from '../stores/session-store';
import type { PlatformSession } from '../types/platform-session';
import type { SessionRenewal } from '../types/session-renewal';

import sessionRenewalProvider from './session-renewal-provider';

export class SessionSignOutHandler {
  constructor(
    private readonly session: PlatformSession,
    private readonly renewal: SessionRenewal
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
