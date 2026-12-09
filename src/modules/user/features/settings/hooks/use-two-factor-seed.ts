import { useEffect } from 'react';

import type { TwoFactorStatus } from '@vilnacrm/crm-platform/routes';

export default function useTwoFactorSeed(
  twoFactorEnabled: boolean | null,
  recordStatus: (status: TwoFactorStatus) => void
): void {
  useEffect(() => {
    if (twoFactorEnabled !== null) recordStatus(twoFactorEnabled ? 'enabled' : 'disabled');
  }, [twoFactorEnabled, recordStatus]);
}
