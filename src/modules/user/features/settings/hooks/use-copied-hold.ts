import { useEffect, useState } from 'react';

import type { CopiedHoldRequest } from '../types/hooks/copy-announcement';

const HOLD_MS = 3000;

export default function useCopiedHold({ status, message }: CopiedHoldRequest): boolean {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (status !== 'idle') setHeld(status === 'copied');
  }, [status, message]);

  useEffect(() => {
    const timer = held ? setTimeout(() => setHeld(false), HOLD_MS) : undefined;
    return (): void => clearTimeout(timer);
  }, [held, status, message]);

  return held;
}
