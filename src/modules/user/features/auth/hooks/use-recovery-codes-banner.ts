import {
  type ComponentType,
  createElement,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useState,
} from 'react';
import { matchPath, useLocation } from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import useAuthStore from '@auth/stores/use-auth-store';
import useFailureCapture from '@auth/stores/use-failure-capture';
import type { AuthState, AuthStatePatch } from '@auth/types/auth-store';
import type { FailureCapture } from '@auth/types/failure-capture';
import type { RecoveryCodesNoticeProps } from '@auth/types/two-factor/recovery-codes-notice';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import RouteFallback from '@vilnacrm/crm-platform/ui/route-fallback';
import muiThemeShellLoader from '@vilnacrm/crm-platform/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/crm-platform/ui/theme/themed-chunk-loader';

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

export default function useRecoveryCodesBanner(): ReactNode {
  const remaining = useAuthStore((state: AuthState) => state.recoveryCodesRemaining);
  const onSettings = matchPath(USER_ROUTE_PATHS.settings, useLocation().pathname) !== null;
  const capture = useFailureCapture('auth:recovery-notice-load');
  const [Notice] = useState(() => lazyNotice(capture));

  useEffect(() => {
    if (onSettings && remaining !== null) dismiss();
  });

  if (remaining === null || onSettings) return undefined;
  return createElement(
    Suspense,
    { fallback: createElement(RouteFallback, { minHeight: '5.125rem' }) },
    createElement(Notice, { count: remaining, onDismiss: dismiss })
  );
}
