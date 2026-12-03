import { create } from 'zustand';

import type { AvatarOverrideStore } from '../types/avatar';

const useAvatarOverrideStore = create<AvatarOverrideStore>()((set) => ({
  override: null,
  set: (override): void => set({ override }),
}));

export default useAvatarOverrideStore;
