import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import useTwoFactorStatusState from '@/modules/user/lib/two-factor/use-two-factor-status-state';
import useAuthStore from '@auth/stores/use-auth-store';
import useConnectivityStore from '@vilnacrm/crm-platform/connectivity';
import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import sessionStore from '@vilnacrm/crm-platform/session';

export function resetClientStores(): void {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  sessionStore.seed(null);
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  useCurrentUserOverrideStore.setState(useCurrentUserOverrideStore.getInitialState(), true);
  useTwoFactorStatusState.setState(useTwoFactorStatusState.getInitialState(), true);
}
