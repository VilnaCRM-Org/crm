import type {
  SandboxDemoCredentials,
  SandboxDemoSession,
  SandboxDemoSignIn,
} from '@/modules/user/types/sandbox/sandbox-demo-session';
import sandboxDemoRestoreSource, {
  type SandboxDemoRestoreSource,
} from '@vilnacrm/platform-module/session/sandbox-demo-restore-source';

export class SandboxDemoSessionProvider implements SandboxDemoSignIn {
  private readonly session: SandboxDemoSession = {
    email: 'demo@vilnacrm.com',
    token: 'sandbox-demo-session-token',
  };

  constructor(private readonly restoreSource: SandboxDemoRestoreSource) {}

  public match(credentials: SandboxDemoCredentials): SandboxDemoSession | null {
    return this.restoreSource.active() &&
      credentials.email === this.session.email &&
      credentials.password === 'Demo1234'
      ? this.session
      : null;
  }

  public signIn(credentials: SandboxDemoCredentials): SandboxDemoSession | null {
    const session = this.match(credentials);
    if (session !== null) this.restoreSource.remember();
    return session;
  }
}

const sandboxDemoSessionProvider = new SandboxDemoSessionProvider(sandboxDemoRestoreSource);

export default sandboxDemoSessionProvider;
