import type { RefCallback } from 'react';

import useArrivalFocus from '@vilnacrm/platform-module/hooks/use-arrival-focus';

export default function useFrameFocus(): RefCallback<HTMLElement> | null {
  return useArrivalFocus();
}
