import type { BroadcastEvent, BroadcastEventStop } from '../types/broadcast-event';
import type { BroadcastEventClientOptions } from '../types/broadcast-subscription';

const FIRST_DELAY_MS = 1_000;

const MAX_DELAY_MS = 30_000;

const SEEN_LIMIT = 500;

export default class BroadcastEventClient {
  private readonly seen = new Set<string>();

  private source: EventSource | null = null;

  private timer: number | undefined;

  private attempt = 0;

  private opened = false;

  private cursor = '';

  constructor(private readonly options: BroadcastEventClientOptions) {}

  public open(): BroadcastEventStop {
    this.connect();
    return (): void => {
      window.clearTimeout(this.timer);
      this.source?.close();
    };
  }

  private connect(): void {
    const source = new window.EventSource(this.options.address.resolve(this.cursor));
    this.source = source;
    source.onopen = (): void => {
      this.attempt = 0;
      this.opened = true;
    };
    source.onerror = (): void => this.recover(source);
    source.addEventListener('complete', () => source.close());
    source.addEventListener('next', (frame) => this.accept(source, frame));
  }

  private accept(source: EventSource, frame: MessageEvent<string>): void {
    const { refusal, event } = this.options.results.parse(frame.data);
    if (refusal === undefined) {
      this.deliver(frame.lastEventId, event);
      return;
    }
    source.close();
    this.options.refuse(refusal);
  }

  private deliver(position: string, event: BroadcastEvent | null): void {
    this.cursor = position;
    if (event === null || this.seen.has(event.id)) return;
    this.remember(event.id);
    this.options.receive(event.draft);
  }

  private remember(id: string): void {
    this.seen.add(id);
    const [oldest] = this.seen;
    if (oldest !== undefined && this.seen.size > SEEN_LIMIT) this.seen.delete(oldest);
  }

  private recover(source: EventSource): void {
    const browserRetries = this.opened && source.readyState !== window.EventSource.CLOSED;
    this.opened = false;
    if (browserRetries) return;
    source.close();
    const ceiling = Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** this.attempt);
    this.attempt += 1;
    this.timer = window.setTimeout(() => this.connect(), ceiling * (0.5 + Math.random() / 2));
  }
}
