import type { ModuleLoader } from '@/lib/reliability/types/module-loader';
import type { AuthProviderLoader } from '@auth/stores';
import type { AuthTokensLoader } from '@auth/types/password-recovery/recovery-run';

export interface AuthStoresModule {
  readonly AuthProviderLoader: typeof AuthProviderLoader;
}

export interface SessionRefreshLoaders {
  readonly stores: ModuleLoader<AuthStoresModule>;
  readonly tokens: AuthTokensLoader;
}
