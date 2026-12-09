import { type JSX, Suspense } from 'react';
import { Outlet } from 'react-router';

import RouteFallback from '@vilnacrm/crm-platform/ui/route-fallback';

import useRootLayoutDir from './use-root-layout-dir';

export default function RootLayout(): JSX.Element {
  useRootLayoutDir();
  return (
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  );
}
