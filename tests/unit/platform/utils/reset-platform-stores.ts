import useConnectivityStore from '@vilnacrm/crm-platform/connectivity';
import useNotificationOutletStore from '@vilnacrm/crm-platform/notifications';

const resetPlatformStores = (): void => {
  useConnectivityStore.setState(useConnectivityStore.getInitialState(), true);
  useNotificationOutletStore.setState(useNotificationOutletStore.getInitialState(), true);
};

export default resetPlatformStores;
