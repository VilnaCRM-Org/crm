import Box from '@mui/material/Box';
import { type JSX, Suspense } from 'react';

import UIFooter from '@/components/ui-footer';
import AuthSkeleton from '@/modules/user/components/skeletons/auth-skeleton';
import UIBackToMain from '@/modules/user/components/ui-back-to-main';
import AuthErrorBoundary from '@auth/components/auth-error-boundary';
import type { AuthPageLayoutProps } from '@auth/types/auth-page-layout';
import useArrivalFocus from '@vilnacrm/crm-platform/hooks/use-arrival-focus';

export default function AuthPageLayout({ children }: AuthPageLayoutProps): JSX.Element {
  const focusOnArrival = useArrivalFocus();

  return (
    <>
      <UIBackToMain />
      <Box
        component="main"
        ref={focusOnArrival}
        tabIndex={-1}
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          '&:focus:not(:focus-visible)': { outline: 'none' },
        }}
      >
        <AuthErrorBoundary>
          <Suspense fallback={<AuthSkeleton />}>{children}</Suspense>
        </AuthErrorBoundary>
      </Box>

      <UIFooter />
    </>
  );
}
