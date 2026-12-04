import useCurrentUserOverrideStore from '@/modules/user/features/settings/stores';
import { buildAvatarUrl, buildFullName, buildUserIri } from '@tests/builders';
import loadIsolated from '@tests/unit/utils/isolated-module';
import { resetClientStores } from '@tests/utils/reset-client-stores';

describe('useCurrentUserOverrideStore', () => {
  beforeEach(resetClientStores);

  it('starts with no override at revision 0', () => {
    expect(useCurrentUserOverrideStore.getState()).toMatchObject({ override: null, revision: 0 });
  });

  it('keeps the last published override and counts every publish', () => {
    const first = {
      userId: buildUserIri(),
      fullName: buildFullName(),
      avatarUrl: buildAvatarUrl(),
    };
    const second = { userId: buildUserIri(), fullName: buildFullName(), avatarUrl: null };

    useCurrentUserOverrideStore.getState().publish(first);
    expect(useCurrentUserOverrideStore.getState()).toMatchObject({ override: first, revision: 1 });
    useCurrentUserOverrideStore.getState().publish(second);
    expect(useCurrentUserOverrideStore.getState()).toMatchObject({ override: second, revision: 2 });
  });

  it('is cleared by the shared client-store reset', () => {
    useCurrentUserOverrideStore.getState().publish({
      userId: buildUserIri(),
      fullName: buildFullName(),
      avatarUrl: buildAvatarUrl(),
    });

    resetClientStores();

    expect(useCurrentUserOverrideStore.getState()).toMatchObject({ override: null, revision: 0 });
  });

  it('publishes from a store created inside the test', async () => {
    const store = await loadIsolated(
      async () =>
        (await import('@/modules/user/features/settings/stores/use-current-user-override-store'))
          .default
    );
    const override = { userId: buildUserIri(), fullName: buildFullName(), avatarUrl: null };

    store.getState().publish(override);

    expect(store.getState()).toMatchObject({ override, revision: 1 });
  });
});
