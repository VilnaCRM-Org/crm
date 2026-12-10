import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import useNotificationOutletStore from '@vilnacrm/platform-module/notifications';
import sessionStore from '@vilnacrm/platform-module/session';

const resetPlatformStores = (): void => {
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  sessionStore.seed(null);
  sessionRenewalProvider.provide(null);
};

export default resetPlatformStores;
