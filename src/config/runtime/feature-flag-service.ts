import appConfigSource from './app-config-source';
import flagRelaySource from './flags/flag-relay-source';
import type { FeatureFlag, FeatureFlagNames, FeatureFlagSnapshot } from './types/feature-flag';

const FEATURE_FLAG_DEFAULTS: FeatureFlagSnapshot = Object.freeze({
  broadcastEvents: false,
});

export class FeatureFlagService {
  private readonly latched = new Map<FeatureFlag, boolean>();

  /** The first value read for a flag is kept for the document, so the UI never flips. */
  public isEnabled(flag: FeatureFlag): boolean {
    const value = this.latched.get(flag) ?? this.evaluate(flag);
    this.latched.set(flag, value);

    return value;
  }

  /**
   * A fresh value outside the latch, for code that must act on the relay: it waits at most `maxMs`
   * for the relay. Never rejects; false when the relay failed or did not answer in time.
   */
  public async waitForFlag(flag: FeatureFlag, maxMs: number): Promise<boolean> {
    return (await flagRelaySource.readyWithin(maxMs)) && this.evaluate(flag);
  }

  public names(): FeatureFlagNames {
    const flags = Object.keys(FEATURE_FLAG_DEFAULTS) as FeatureFlag[];

    return { items: flags.map((name) => ({ name })) };
  }

  public snapshot(): FeatureFlagSnapshot {
    const entries = this.names().items.map(({ name }) => [name, this.isEnabled(name)]);

    return Object.fromEntries(entries) as FeatureFlagSnapshot;
  }

  private evaluate(flag: FeatureFlag): boolean {
    return flagRelaySource.flag(flag) ?? appConfigSource.flag(flag) ?? FEATURE_FLAG_DEFAULTS[flag];
  }
}

const featureFlagService = new FeatureFlagService();

export default featureFlagService;
