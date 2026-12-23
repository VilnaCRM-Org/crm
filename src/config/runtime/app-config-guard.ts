import appConfigSource, { APP_CONFIG_ELEMENT_ID } from './app-config-source';
import type { AppConfigUrlKey } from './types/app-config';

/**
 * The cluster image names the settings it cannot start without in the `data-required` attribute of
 * the configuration block, because its bundle would otherwise fall back to the addresses of the
 * local mocks (docs/serving.md). No other shell has the attribute, so nothing is required there.
 */
class AppConfigGuard {
  public assertComplete(): void {
    const block = document.getElementById(APP_CONFIG_ELEMENT_ID);
    const required = block?.dataset.required?.split(' ') ?? [];
    const missing = required.filter(
      (key) => appConfigSource.url(key as AppConfigUrlKey) === undefined
    );

    if (missing.length > 0) {
      throw new Error(
        `The #${APP_CONFIG_ELEMENT_ID} runtime configuration block has no valid address for: ` +
          `${missing.join(', ')}.`
      );
    }
  }
}

const appConfigGuard = new AppConfigGuard();

export default appConfigGuard;
