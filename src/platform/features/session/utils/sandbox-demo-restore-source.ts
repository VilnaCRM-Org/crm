import rawEnv from '../../../config/env/raw-env';
import type { SandboxDemoHost } from '../types/sandbox-demo-host';

export class SandboxDemoRestoreSource {
  private readonly email = 'demo@vilnacrm.com';

  private readonly token = 'sandbox-demo-session-token';

  private readonly storageKey = 'vilnacrm.sandbox-demo-session';

  constructor(private readonly host: SandboxDemoHost = globalThis) {}

  public restore(): string | null {
    try {
      return this.active() && this.host.localStorage.getItem(this.storageKey) === this.email
        ? this.token
        : null;
    } catch {
      return null;
    }
  }

  public remember(): boolean {
    return this.persist(this.email);
  }

  public forget(): boolean {
    return this.persist(null);
  }

  public active(): boolean {
    const hostname = this.host.location?.hostname;

    return (
      rawEnv.nodeEnv() !== 'production' || (hostname !== undefined && this.isSandboxHost(hostname))
    );
  }

  private persist(email: string | null): boolean {
    try {
      if (email === null) this.host.localStorage.removeItem(this.storageKey);
      else this.host.localStorage.setItem(this.storageKey, email);
      return true;
    } catch {
      return false;
    }
  }

  private isSandboxHost(hostname: string): boolean {
    return (
      hostname.startsWith('sandbox-crm-') &&
      hostname.endsWith('.amazonaws.com') &&
      hostname.split('.').some((label) => label === 's3-website' || label.startsWith('s3-website-'))
    );
  }
}

const sandboxDemoRestoreSource = new SandboxDemoRestoreSource();

export default sandboxDemoRestoreSource;
