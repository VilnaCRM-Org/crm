import Box from '@mui/material/Box';
import { type JSX, Suspense } from 'react';

import AuthSkeleton from '@/modules/user/components/skeletons/auth-skeleton';
import UIBackToMain from '@/modules/user/components/ui-back-to-main';
import AuthErrorBoundary from '@auth/components/auth-error-boundary';
import type { AuthPageLayoutProps } from '@auth/types/auth-page-layout';
import useArrivalFocus from '@vilnacrm/platform-module/hooks/use-arrival-focus';
import UIFooter from '@vilnacrm/platform-module/ui/ui-footer';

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
