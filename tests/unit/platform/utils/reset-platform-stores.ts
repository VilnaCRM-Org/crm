import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import useConnectivityStore from '@vilnacrm/crm-platform/connectivity';
import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';
import sessionStore from '@vilnacrm/crm-platform/session';

const resetPlatformStores = (): void => {
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
  sessionStore.seed(null);
  sessionRenewalProvider.provide(null);
};

export default resetPlatformStores;
