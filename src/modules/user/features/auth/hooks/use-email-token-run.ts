import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from 'react';

import useEmailTokenRedeem from '@auth/hooks/use-email-token-redeem';
import useResetToken from '@auth/hooks/use-reset-token';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenFailedOutcome, EmailTokenOutcome } from '@auth/types/email-token/outcome';
import type {
  EmailTokenAttempt,
  EmailTokenAttemptKey,
  EmailTokenRun,
} from '@auth/types/email-token/view';

const MISSING_TOKEN: EmailTokenFailedOutcome = { kind: 'failed', reason: 'invalid_link' };

function useSingleRun(
  { token, attempt, redeem }: EmailTokenAttempt,
  settle: Dispatch<SetStateAction<EmailTokenOutcome | null>>
): void {
  const runs = useRef(new WeakMap<EmailTokenAttemptKey, Promise<EmailTokenOutcome>>());

  useEffect(() => {
    if (token === null) return;
    const run = runs.current.get(attempt) ?? redeem(token);
    runs.current.set(attempt, run);
    void run.then(settle);
  }, [attempt, redeem, settle, token]);
}

export default function useEmailTokenRun(action: EmailTokenAction): EmailTokenRun {
  const token = useResetToken(true);
  const [attempt, setAttempt] = useState<EmailTokenAttemptKey>({ trigger: 'load' });
  const [outcome, setOutcome] = useState<EmailTokenOutcome | null>(
    token === null ? MISSING_TOKEN : null
  );
  useSingleRun({ token, attempt, redeem: useEmailTokenRedeem(action) }, setOutcome);

  return {
    outcome,
    retry: (): void => {
      setOutcome(null);
      setAttempt({ trigger: 'retry' });
    },
  };
}
