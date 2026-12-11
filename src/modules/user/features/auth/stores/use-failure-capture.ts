import { useState } from 'react';

import type { FailureCapture } from '@auth/types/failure-capture';
import observabilityCore from '@vilnacrm/platform-module/observability';

export default function useFailureCapture(source: string): FailureCapture {
  const [capture] = useState<FailureCapture>(() => (error: unknown): void => {
    observabilityCore.captureError(error, { source });
  });
  return capture;
}
