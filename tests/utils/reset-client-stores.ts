import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import useTwoFactorStatusState from '@/modules/user/lib/two-factor/use-two-factor-status-state';
import useAuthStore from '@auth/stores/use-auth-store';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import sessionStore from '@vilnacrm/platform-module/session';

export function resetClientStores(): void {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  sessionStore.seed(null);
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  useCurrentUserOverrideStore.setState(useCurrentUserOverrideStore.getInitialState(), true);
  useTwoFactorStatusState.setState(useTwoFactorStatusState.getInitialState(), true);
}
