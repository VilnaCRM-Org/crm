import { renderHook } from '@testing-library/react';

import useUserAdoption from '@/modules/user/features/settings/hooks/use-user-adoption';
import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import { buildAvatarUrl, buildEmail, buildUserEntity } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';

describe('useUserAdoption', () => {
  beforeEach(resetClientStores);

  it('treats every e-mail as current until a user is adopted', () => {
    const { result } = renderHook(() => useUserAdoption(jest.fn()));

    expect(result.current.isCurrent(buildEmail())).toBe(true);
    expect(result.current.revision()).toBe(0);
  });

  it('records the adopted e-mail and revision before it dispatches', () => {
    const dispatch = jest.fn();
    const user = buildUserEntity();
    const { result } = renderHook(() => useUserAdoption(dispatch));

    result.current.adopt(user);

    expect(result.current.isCurrent(user.email)).toBe(true);
    expect(result.current.isCurrent(buildEmail())).toBe(false);
    expect(result.current.revision()).toBe(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'adopt', user });
  });

  it('publishes the adopted name and photo for the header chip', () => {
    const user = buildUserEntity({ avatarUrl: buildAvatarUrl() });
    const { result } = renderHook(() => useUserAdoption(jest.fn()));

    result.current.adopt(user);

    expect(useCurrentUserOverrideStore.getState()).toMatchObject({
      override: { userId: user.id, fullName: user.fullName, avatarUrl: user.avatarUrl },
      revision: 1,
    });
  });

  it('publishes nothing for a confirmation', () => {
    const { result } = renderHook(() => useUserAdoption(jest.fn()));

    result.current.confirm(buildEmail(), true);

    expect(useCurrentUserOverrideStore.getState().revision).toBe(0);
  });

  it('dispatches a confirmation without moving the revision', () => {
    const dispatch = jest.fn();
    const email = buildEmail();
    const { result } = renderHook(() => useUserAdoption(dispatch));

    result.current.confirm(email, true);

    expect(dispatch).toHaveBeenCalledWith({ type: 'confirm', email, confirmed: true });
    expect(result.current.revision()).toBe(0);
  });
});
