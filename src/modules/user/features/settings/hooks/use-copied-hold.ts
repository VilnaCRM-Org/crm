import { useEffect, useState } from 'react';

import type { CopiedHoldRequest } from '../types/hooks/copy-announcement';

const HOLD_MS = 3000;

export default function useCopiedHold({ status, message }: CopiedHoldRequest): boolean {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (status !== 'idle') setHeld(status === 'copied');
    const timer = setTimeout(() => setHeld(false), HOLD_MS);
    return (): void => clearTimeout(timer);
  }, [status, message]);

  return held;
}
