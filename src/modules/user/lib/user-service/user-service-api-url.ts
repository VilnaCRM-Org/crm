import { inject, injectable } from 'tsyringe';

import { env } from '@vilnacrm/platform-module/env';
import RUNTIME_TOKENS from '@vilnacrm/platform-module/runtime-config/tokens';
import type { AppConfigReader } from '@vilnacrm/platform-module/runtime-config/types';

const TRAILING_SLASHES = /\/+$/;

@injectable()
export default class UserServiceApiUrl {
  private readonly fallback = 'http://localhost:8080';

  private readonly productionMessage =
    'A user-service API URL must be defined in production environment. Set apiBaseUrl in the ' +
    'runtime configuration (APP_CONFIG_API_BASE_URL) or REACT_APP_MOCKOON_URL at build time. ' +
    'Cannot default to localhost.';

  constructor(@inject(RUNTIME_TOKENS.AppConfig) private readonly appConfig: AppConfigReader) {}

  public resolve(path: string): string {
    const base = this.appConfig.apiBaseUrl() ?? env.get().mockoonUrl;

    if (env.isProduction() && !base) {
      throw new Error(this.productionMessage);
    }

    return `${(base || this.fallback).replace(TRAILING_SLASHES, '')}${path}`;
  }
}
