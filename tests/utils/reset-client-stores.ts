import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import useAuthStore from '@auth/stores/use-auth-store';
import useConnectivityStore from '@vilnacrm/crm-platform/connectivity';
import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';

export function resetClientStores(): void {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  useCurrentUserOverrideStore.setState(useCurrentUserOverrideStore.getInitialState(), true);
}
