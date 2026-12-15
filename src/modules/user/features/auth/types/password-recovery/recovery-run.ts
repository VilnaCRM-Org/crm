import type AUTH_TOKENS from '@/modules/user/config/tokens';
import type { ModuleLoader } from '@vilnacrm/platform-module/reliability/types';

export interface AuthTokensModule {
  readonly default: typeof AUTH_TOKENS;
}

export type AuthTokensLoader = ModuleLoader<AuthTokensModule>;
