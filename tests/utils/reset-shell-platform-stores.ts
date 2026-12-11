import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import sessionStore from '@vilnacrm/platform-module/session';

export default function resetShellPlatformStores(): void {
  sessionStore.seed(null);
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
}
