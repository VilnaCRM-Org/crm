import { useCallback } from 'react';

import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type { EmailTokenRedeem } from '@auth/types/email-token/view';
import emailTokenRedeemHandler from '@auth/utils/email-token-redeem-handler';

export default function useEmailTokenRedeem(action: EmailTokenAction): EmailTokenRedeem {
  return useCallback(
    (token: string): Promise<EmailTokenOutcome> => emailTokenRedeemHandler.redeem(action, token),
    [action]
  );
}
