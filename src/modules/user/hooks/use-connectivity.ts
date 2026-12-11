import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import type { ConnectivityState } from '@vilnacrm/platform-module/connectivity/types';

// Container-free on purpose: the auth forms read it on the paint path (issue #147).
export default function useConnectivity(): boolean {
  return useConnectivityStore((state: ConnectivityState): boolean => state.online);
}
