import { OFREPWebProvider } from '@openfeature/ofrep-web-provider';
import { OpenFeature, type Provider } from '@openfeature/web-sdk';

import type { FeatureFlag } from '../types/feature-flag';

import flagTargetingKeySource from './flag-targeting-key-source';

const APP = 'crm';
const TRAILING_SLASHES = /\/+$/;

// The only module that imports the OpenFeature SDK. `FlagRelaySource` loads it on demand, so it
// must never be imported statically: the SDK would then join the main bundle.
export class FlagRelayClient {
  // `setProviderAndWait` and not `setProvider`: the latter logs a failed start to the console, this
  // one rejects and leaves the decision to the caller. Nothing is cached in localStorage, and an
  // answer of the relay cannot make the page open an event stream.
  public async connect(endpoint: string): Promise<void> {
    const provider = new OFREPWebProvider({
      baseUrl: endpoint.replace(TRAILING_SLASHES, ''),
      cacheMode: 'disabled',
      changeDetection: 'none',
    }) as Provider;

    await OpenFeature.setProviderAndWait(provider, {
      targetingKey: flagTargetingKeySource.key(),
      app: APP,
    });
  }

  // The SDK answers the default for a flag that is unknown, broken or not a boolean. When two
  // opposite defaults give the same answer, the value comes from the relay.
  public flag(name: FeatureFlag): boolean | undefined {
    const client = OpenFeature.getClient();
    const value = client.getBooleanValue(name, false);

    return value === client.getBooleanValue(name, true) ? value : undefined;
  }
}

const flagRelayClient = new FlagRelayClient();

export default flagRelayClient;
