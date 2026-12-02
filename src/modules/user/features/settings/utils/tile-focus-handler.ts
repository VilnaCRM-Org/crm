import type { TileFocus, TileControlBox } from '../types/components/social-networks';

export default class TileFocusHandler implements TileFocus {
  public readonly controlRef: TileControlBox = { current: null };

  private held = false;

  private lost = false;

  public readonly attach = (node: HTMLButtonElement | null): (() => void) => {
    this.controlRef.current = node;
    return (): void => {
      this.lost = document.activeElement === node || (this.held && this.unfocused());
    };
  };

  public hold(): void {
    this.held = true;
    this.controlRef.current?.focus();
  }

  public restore(): void {
    if (this.lost) this.handOver();
    this.held = false;
    this.lost = false;
  }

  public release(): void {
    window.removeEventListener('focus', this.watch);
    window.removeEventListener('blur', this.watch);
  }

  private handOver(): void {
    this.controlRef.current?.focus();
    window.addEventListener('focus', this.watch);
    window.addEventListener('blur', this.watch);
  }

  private readonly watch = (event: Event): void => {
    this.release();
    if (event.type === 'focus') window.setTimeout(() => this.reclaim(), 0);
  };

  private reclaim(): void {
    if (this.unfocused()) this.controlRef.current?.focus();
  }

  private unfocused(): boolean {
    return document.activeElement === document.body;
  }
}
