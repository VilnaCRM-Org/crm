import type { SessionExpiryHandlerDeps } from '@auth/types/session/session-expiry-handler-deps';

export default class SessionExpiryHandler {
  private readonly leadMs = 60_000;

  private readonly ttlMs = 900_000;

  private readonly retryMs = 15_000;

  private active = true;

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly deps: SessionExpiryHandlerDeps) {}

  public arm(token: string): void {
    this.timer = setTimeout(() => void this.handle(), this.delayFor(token));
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

  private async handle(): Promise<void> {
    const kind = await this.deps.session.refresh();
    if (this.active && kind === 'transient') {
      this.timer = setTimeout(() => void this.handle(), this.retryMs);
    }
  }
}
