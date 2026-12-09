import sandboxDemoRestoreSource from '@vilnacrm/crm-platform/session/sandbox-demo-restore-source';

import preloadedAuthTokenSeed from './preloaded-auth-token';
import type { SessionRestoreSource, SessionTokenSeed } from './types/session-seed';

export class SessionSeedSource {
  constructor(
    private readonly demoSession: SessionRestoreSource,
    private readonly preloadedSeed: SessionTokenSeed
  ) {}

  public read(): string | null {
    return this.demoSession.restore() ?? this.preloadedSeed.read();
  }
}

const sessionSeedSource = new SessionSeedSource(sandboxDemoRestoreSource, preloadedAuthTokenSeed);

export default sessionSeedSource;
