import { useMemo } from 'react';
import type { InjectionToken } from 'tsyringe';

import containerProvider from '@vilnacrm/platform-module/di/container';

export default function useService<T>(token: InjectionToken<T>): T {
  return useMemo(() => containerProvider.current().resolve<T>(token), [token]);
}

export { useService };
