import { act, renderHook } from '@testing-library/react';

import useConnectivity from '@/modules/user/hooks/use-connectivity';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';

describe('useConnectivity', () => {
  beforeEach(() => resetClientStores());

  it('reads the current online flag from the connectivity store', () => {
    const { result } = renderHook(() => useConnectivity());

    expect(result.current).toBe(true);
  });

  it('re-renders when the browser goes offline and back online', () => {
    const { result } = renderHook(() => useConnectivity());

    act(() => useConnectivityStore.setState({ online: false }));
    expect(result.current).toBe(false);

    act(() => useConnectivityStore.setState({ online: true }));
    expect(result.current).toBe(true);
  });

  it('re-renders a useConnectivity consumer only when the flag changes', () => {
    const probe = jest.fn();
    const { result } = renderHook(() => {
      probe();
      return useConnectivity();
    });
    expect(result.current).toBe(true);
    expect(probe).toHaveBeenCalledTimes(1);

    act(() => useConnectivityStore.setState({ online: true }));
    expect(probe).toHaveBeenCalledTimes(1);

    act(() => useConnectivityStore.setState({ online: false }));
    expect(result.current).toBe(false);
    expect(probe).toHaveBeenCalledTimes(2);
  });
});
