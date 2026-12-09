import type { SessionRejection } from '../../../types/routing/protected-outlet-context';
import type { SessionRefreshKind } from '../types/session-grant';
import type { SessionRenewal } from '../types/session-renewal';
import type { SessionRenewer } from '../types/session-renewer';

export class SessionRenewalProvider implements SessionRenewal {
  private renewer: SessionRenewer | null = null;

  public provide(renewer: SessionRenewer | null): void {
    this.renewer = renewer;
  }

  public async refresh(): Promise<SessionRefreshKind> {
    return this.renewer === null ? 'refused' : this.renewer.refresh();
  }

  public async rejected(token: string | null, current: string | null): Promise<SessionRejection> {
    if (this.renewer === null || current === null) return 'refused';
    return token === current ? this.renewer.refresh() : 'refreshed';
  }

  public async signOut(token: string): Promise<void> {
    await this.renewer?.signOut(token);
  }
}

const sessionRenewalProvider = new SessionRenewalProvider();

export default sessionRenewalProvider;
