import preloadedAuthTokenSeed from './preloaded-auth-token';
import sandboxDemoSessionProvider from './sandbox-demo-session-provider';
import type { SessionRestoreSource, SessionTokenSeed } from './types/session-seed';

export class SessionSeedSource {
  constructor(
    private readonly demoSession: SessionRestoreSource,
    private readonly preloadedSeed: SessionTokenSeed
  ) {}

  public read(): string | null {
    return this.demoSession.restore()?.token ?? this.preloadedSeed.read();
  }
}

const sessionSeedSource = new SessionSeedSource(sandboxDemoSessionProvider, preloadedAuthTokenSeed);

export default sessionSeedSource;
