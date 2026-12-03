import useAvatarOverrideStore from '@/modules/user/features/settings/stores';
import { buildAvatarUrl, buildUserIri } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';

describe('useAvatarOverrideStore', () => {
  beforeEach(resetClientStores);

  it('starts with no override', () => {
    expect(useAvatarOverrideStore.getState().override).toBeNull();
  });

  it('keeps the last override that was set', () => {
    const first = { userId: buildUserIri(), avatarUrl: buildAvatarUrl() };
    const second = { userId: buildUserIri(), avatarUrl: null };

    useAvatarOverrideStore.getState().set(first);
    expect(useAvatarOverrideStore.getState().override).toEqual(first);
    useAvatarOverrideStore.getState().set(second);
    expect(useAvatarOverrideStore.getState().override).toEqual(second);
  });

  it('is cleared by the shared client-store reset', () => {
    useAvatarOverrideStore.getState().set({ userId: buildUserIri(), avatarUrl: null });

    resetClientStores();

    expect(useAvatarOverrideStore.getState().override).toBeNull();
  });
});
