interface Frame {
  readonly data: string;
  readonly lastEventId: string;
}

type Listener = (frame: Frame) => void;

export default class FakeEventSource {
  public static readonly CONNECTING = 0;

  public static readonly OPEN = 1;

  public static readonly CLOSED = 2;

  public static opened: FakeEventSource[] = [];

  public readyState = FakeEventSource.CONNECTING;

  public closes = 0;

  public onopen: (() => void) | null = null;

  public onerror: (() => void) | null = null;

  public onmessage: Listener | null = null;

  private readonly listeners = new Map<string, Listener[]>();

  private buffer = '';

  constructor(
    public readonly url: string,
    public readonly init?: EventSourceInit
  ) {
    FakeEventSource.opened.push(this);
  }

  public get withCredentials(): boolean {
    return this.init?.withCredentials ?? false;
  }

  public static last(): FakeEventSource {
    const source = FakeEventSource.opened.at(-1);
    if (source === undefined) throw new Error('No EventSource was opened');
    return source;
  }

  public addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  public close(): void {
    this.closes += 1;
    this.readyState = FakeEventSource.CLOSED;
  }

  public open(): void {
    if (this.readyState === FakeEventSource.CLOSED) return;
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
    this.run('open', this.frameOf(''));
  }

  public next(data: string, id?: string): void {
    this.dispatch('next', data, id);
  }

  public complete(): void {
    this.dispatch('complete', '');
  }

  public emit(name: string, data: string, id?: string): void {
    this.dispatch(name, data, id);
  }

  public fail(state: number): void {
    if (this.readyState === FakeEventSource.CLOSED) return;
    this.readyState = state;
    this.onerror?.();
    this.run('error', this.frameOf(''));
  }

  private dispatch(name: string, data: string, id?: string): void {
    if (this.readyState === FakeEventSource.CLOSED) return;
    if (this.readyState === FakeEventSource.CONNECTING) {
      throw new Error(`A ${name} block arrived before the source opened`);
    }
    if (id !== undefined) this.buffer = id;
    const frame = this.frameOf(data);
    this.run(name, frame);
    if (name === 'message') this.onmessage?.(frame);
  }

  private frameOf(data: string): Frame {
    return { data, lastEventId: this.buffer };
  }

  private run(name: string, frame: Frame): void {
    this.listeners.get(name)?.forEach((listener) => listener(frame));
  }
}
