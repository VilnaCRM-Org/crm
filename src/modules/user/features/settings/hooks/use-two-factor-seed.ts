import { useEffect } from 'react';

import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';

export default function useTwoFactorSeed(
  twoFactorEnabled: boolean | null,
  recordStatus: (status: TwoFactorStatus) => void
): void {
  useEffect(() => {
    if (twoFactorEnabled !== null) recordStatus(twoFactorEnabled ? 'enabled' : 'disabled');
  }, [twoFactorEnabled, recordStatus]);
}
