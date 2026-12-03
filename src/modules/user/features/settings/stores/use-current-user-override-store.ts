import { create } from 'zustand';

import type { CurrentUserOverrideStore } from '../types/current-user/current-user-override';

const useCurrentUserOverrideStore = create<CurrentUserOverrideStore>()((set) => ({
  override: null,
  revision: 0,
  publish: (override): void => set(({ revision }) => ({ override, revision: revision + 1 })),
}));

export default useCurrentUserOverrideStore;
