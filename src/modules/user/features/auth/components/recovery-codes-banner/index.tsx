import { type ComponentType, type JSX, lazy, Suspense, useEffect, useState } from 'react';
import { matchPath, useLocation } from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import useAuthStore from '@auth/stores/use-auth-store';
import useFailureCapture from '@auth/stores/use-failure-capture';
import type { AuthState, AuthStatePatch } from '@auth/types/auth-store';
import type { FailureCapture } from '@auth/types/failure-capture';
import type { RecoveryCodesNoticeProps } from '@auth/types/two-factor/recovery-codes-notice';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import RouteFallback from '@vilnacrm/platform-module/ui/route-fallback';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';

function NoticeUnavailable(): null {
  return null;
}

const dismiss = (): void => {
  const patch: AuthStatePatch = { recoveryCodesRemaining: null };
  useAuthStore.setState(patch);
};

function lazyNotice(capture: FailureCapture): ComponentType<RecoveryCodesNoticeProps> {
  const loader = new ThemedChunkLoader<RecoveryCodesNoticeProps>(
    new ChunkRetryLoader(
      () =>
        import(
          /* webpackChunkName: "recovery-codes-notice" */ '@auth/components/recovery-codes-notice'
        )
    ),
    muiThemeShellLoader
  );
  return lazy(() =>
    loader.load().catch((error: unknown) => {
      capture(error);
      return { default: NoticeUnavailable };
    })
  );
}

export default function RecoveryCodesBanner(): JSX.Element | null {
  const remaining = useAuthStore((state: AuthState) => state.recoveryCodesRemaining);
  const onSettings = matchPath(USER_ROUTE_PATHS.settings, useLocation().pathname) !== null;
  const capture = useFailureCapture('auth:recovery-notice-load');
  const [Notice] = useState(() => lazyNotice(capture));

  useEffect(() => {
    if (onSettings && remaining !== null) dismiss();
  });

  if (remaining === null || onSettings) return null;
  return (
    <Suspense fallback={<RouteFallback minHeight="5.125rem" />}>
      <Notice count={remaining} onDismiss={dismiss} />
    </Suspense>
  );
}
