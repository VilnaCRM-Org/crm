import loadIsolated from '@tests/unit/utils/isolated-module';
import useConnectivityStore from '@vilnacrm/crm-platform/connectivity';

import resetPlatformStores from '../../../utils/reset-platform-stores';

describe('useConnectivityStore', () => {
  beforeEach(() => resetPlatformStores());

  it('starts online in a freshly loaded module', async () => {
    const fresh = await loadIsolated(
      async () => (await import('@vilnacrm/crm-platform/connectivity')).default
    );

    expect(fresh.getState()).toEqual({ online: true });
  });

  it('writes a new flag and notifies subscribers when it changes', () => {
    const listener = jest.fn();
    const unsubscribe = useConnectivityStore.subscribe(listener);

    useConnectivityStore.setState({ online: false });
    unsubscribe();

    expect(useConnectivityStore.getState()).toEqual({ online: false });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('restores the online baseline through the reset helper', () => {
    useConnectivityStore.setState({ online: false });

    resetPlatformStores();

    expect(useConnectivityStore.getState()).toEqual({ online: true });
  });
});
