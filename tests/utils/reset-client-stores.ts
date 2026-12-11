import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import useTwoFactorStatusState from '@/modules/user/lib/two-factor/use-two-factor-status-state';
import useAuthStore from '@auth/stores/use-auth-store';
import resetShellPlatformStores from '@tests/utils/reset-shell-platform-stores';

export function resetClientStores(): void {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  resetShellPlatformStores();
  useCurrentUserOverrideStore.setState(useCurrentUserOverrideStore.getInitialState(), true);
  useTwoFactorStatusState.setState(useTwoFactorStatusState.getInitialState(), true);
}
