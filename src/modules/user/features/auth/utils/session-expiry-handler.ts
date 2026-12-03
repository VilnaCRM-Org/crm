import type SessionTokenProvider from '@auth/data-providers/session-token-provider';
import type { SessionExpiryHandlerDeps } from '@auth/types/session/session-expiry-handler-deps';
import type { SessionRefreshKind } from '@auth/types/session/session-refresh';

export default class SessionExpiryHandler {
  private readonly leadMs = 60_000;

  private readonly ttlMs = 900_000;

  private readonly retryMs = 15_000;

  private active = true;

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: SessionExpiryHandlerDeps) {}

  public arm(token: string): void {
    this.timer = setTimeout(() => void this.handle(true), this.delayFor(token));
  }

  public cancel(): void {
    this.active = false;
    clearTimeout(this.timer);
  }

  private delayFor(token: string): number {
    const now = Date.now();
    const expiresAt = this.deps.expiry.expiresAt(token) ?? now + this.ttlMs;
    return Math.max(Math.min(expiresAt - now, this.ttlMs) - this.leadMs, this.retryMs);
  }

  private async handle(retry: boolean): Promise<void> {
    const kind = await this.refreshOnce();
    if (this.active && retry && kind === 'transient') {
      this.timer = setTimeout(() => void this.handle(false), this.retryMs);
    }
  }

  private async refreshOnce(): Promise<SessionRefreshKind> {
    try {
      const [{ AuthProviderLoader }, { default: tokens }] = await Promise.all([
        this.deps.loaders.stores.load(),
        this.deps.loaders.tokens.load(),
      ]);
      const providers = new AuthProviderLoader();
      const provider = await providers.resolve<SessionTokenProvider>(tokens.SessionTokenProvider);
      return (await provider.refresh()).kind;
    } catch {
      return 'transient';
    }
  }
}
