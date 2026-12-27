import appConfigSource from '../app-config-source';
import type { FeatureFlag } from '../types/feature-flag';

import type { FlagRelayClient } from './flag-relay-client';

// Without `flagsEndpoint` the relay is switched off: no request is sent and the SDK is not loaded.
class FlagRelaySource {
  private client: FlagRelayClient | undefined;

  private connection: Promise<boolean> | undefined;

  /**
   * Connects once per document. Never rejects: true when the flags can be read (the relay answered,
   * or it is switched off), false when the relay failed.
   */
  public connect(): Promise<boolean> {
    this.connection ??= this.open();

    return this.connection;
  }

  /** The outcome of `connect`, or false when it is still open after `maxMs`. */
  public async readyWithin(maxMs: number): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), maxMs);
    });
    const ready = await Promise.race([this.connect(), timeout]);
    clearTimeout(timer);

    return ready;
  }

  public flag(name: FeatureFlag): boolean | undefined {
    return this.client?.flag(name);
  }

  private async open(): Promise<boolean> {
    try {
      const endpoint = appConfigSource.url('flagsEndpoint');
      if (endpoint !== undefined) await this.load(endpoint);

      return true;
    } catch {
      return false;
    }
  }

  private async load(endpoint: string): Promise<void> {
    const { default: client } = await import(
      /* webpackChunkName: "flag-relay" */ './flag-relay-client'
    );
    await client.connect(endpoint);
    this.client = client;
  }
}

const flagRelaySource = new FlagRelaySource();

export default flagRelaySource;
