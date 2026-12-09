import { create } from 'zustand';

import type { TwoFactorStatusState } from '@/modules/user/types/two-factor/two-factor-status';

export const UNKNOWN_TWO_FACTOR_STATUS: TwoFactorStatusState = { status: 'unknown' };

const useTwoFactorStatusState = create<TwoFactorStatusState>()(() => UNKNOWN_TWO_FACTOR_STATUS);

export default useTwoFactorStatusState;
