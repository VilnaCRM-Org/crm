import type { RefCallback } from 'react';

import useArrivalFocus from '@vilnacrm/crm-platform/hooks/use-arrival-focus';

export default function useFrameFocus(): RefCallback<HTMLElement> | null {
  return useArrivalFocus();
}
