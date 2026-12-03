import { useCallback, useState } from 'react';

import ChunkRetryLoader from '@/lib/reliability/chunk-retry-loader';
import type EmailTokenProvider from '@auth/data-providers/email-token-provider';
import useAuthProviderLoader from '@auth/hooks/use-auth-provider-loader';
import useFailureCapture from '@auth/stores/use-failure-capture';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenFailedOutcome, EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type { EmailTokenRedeem } from '@auth/types/email-token/view';

const LOAD_FAILURE: EmailTokenFailedOutcome = { kind: 'failed', reason: 'transient' };

export default function useEmailTokenRedeem(action: EmailTokenAction): EmailTokenRedeem {
  const loader = useAuthProviderLoader();
  const capture = useFailureCapture('auth:email-token-load');
  const [tokensLoader] = useState(
    () => new ChunkRetryLoader(() => import('@/modules/user/config/tokens'))
  );
  return useCallback(
    async (token: string): Promise<EmailTokenOutcome> => {
      const tokens = await tokensLoader.load().catch((error: unknown) => {
        capture(error);
        return null;
      });
      if (tokens === null) return LOAD_FAILURE;
      return loader
        .resolve<EmailTokenProvider>(tokens.default.EmailTokenProvider)
        .then((provider) => provider.redeem(action, token))
        .catch(() => LOAD_FAILURE);
    },
    [action, capture, loader, tokensLoader]
  );
}
