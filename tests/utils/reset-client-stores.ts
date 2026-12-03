import useConnectivityStore from '@/lib/connectivity/use-connectivity-store';
import useNotificationOutletStore from '@/lib/notifications/use-notification-outlet-store';
import useAvatarOverrideStore from '@/modules/user/features/settings/stores';
import useAuthStore from '@auth/stores/use-auth-store';

export function resetClientStores(): void {
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  useAvatarOverrideStore.setState(useAvatarOverrideStore.getInitialState(), true);
}
