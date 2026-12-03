import { useEffect } from 'react';

import type { TwoFactorStatus } from '@/routes/types/protected-outlet-context';

export default function useTwoFactorSeed(
  twoFactorEnabled: boolean | null,
  recordStatus: (status: TwoFactorStatus) => void
): void {
  useEffect(() => {
    if (twoFactorEnabled !== null) recordStatus(twoFactorEnabled ? 'enabled' : 'disabled');
  }, [twoFactorEnabled, recordStatus]);
}
