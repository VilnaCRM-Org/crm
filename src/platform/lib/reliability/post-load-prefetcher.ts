import type { ModuleLoaders } from '../../types/reliability/module-loader';
import type { PrefetchHost, PrefetchHostEvent } from '../../types/reliability/prefetch-host';

const PREFETCH_DELAY_MS = 2000;

export default class PostLoadPrefetcher<TModule> {
  private readonly intentEvents: readonly PrefetchHostEvent[] = ['pointerdown', 'keydown'];

  private attached = false;

  private started = false;

  constructor(private readonly targets: ModuleLoaders<TModule>) {}

  public attach(host: PrefetchHost): void {
    if (this.attached) return;
    this.attached = true;

    if (host.document.readyState === 'complete') {
      this.awaitIntent(host);
      return;
    }

    host.addEventListener('load', () => this.awaitIntent(host), { once: true });
  }

  private awaitIntent(host: PrefetchHost): void {
    this.intentEvents.forEach((type) => {
      host.addEventListener(type, () => this.start(host), { once: true, passive: true });
    });
  }

  private start(host: PrefetchHost): void {
    if (this.started) return;
    this.started = true;
    host.setTimeout(() => this.prefetch(host), PREFETCH_DELAY_MS);
  }

  private prefetch(host: PrefetchHost): void {
    if (!host.navigator.onLine) {
      host.addEventListener('online', () => this.prefetch(host), { once: true });
      return;
    }

    Promise.allSettled(this.targets.items.map((target) => target.load()));
  }
}
