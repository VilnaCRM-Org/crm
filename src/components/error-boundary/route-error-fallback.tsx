import { type JSX, useCallback, useEffect } from 'react';
import { isRouteErrorResponse, useLocation, useNavigate, useRouteError } from 'react-router';

import pageReloadNavigator from '@vilnacrm/platform-module/reliability/page-reload-navigator';
import strategyDetector from '@vilnacrm/platform-module/reliability/recovery-strategy-detector';
import ErrorFallback from '@vilnacrm/platform-module/ui/error-boundary/error-fallback';
import type { RouteErrorProps } from '@vilnacrm/platform-module/ui/error-boundary/types';

function toError(routeError: unknown): Error {
  if (routeError instanceof Error) return routeError;
  if (isRouteErrorResponse(routeError)) {
    return new Error(`${routeError.status} ${routeError.statusText}`);
  }
  return new Error('Unknown route error');
}

const reloadPage = (): void => {
  pageReloadNavigator.reload();
};

const focusMainWhenFocusWasLost = (): void => {
  if (document.activeElement !== document.body) return;
  document.querySelector<HTMLElement>('main[tabindex="-1"]')?.focus();
};

const scheduleFocusCheck = (): void => {
  window.requestAnimationFrame(focusMainWhenFocusWasLost);
};

export default function RouteErrorFallback({ landmark }: RouteErrorProps): JSX.Element {
  const routeError = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();
  const recovery = strategyDetector.classify(routeError);
  const { pathname, search, hash, state, key } = location;
  const reset = useCallback((): void => {
    navigate({ pathname, search, hash }, { replace: true, state });
  }, [navigate, pathname, search, hash, state]);

  useEffect(() => scheduleFocusCheck);

  return (
    <ErrorFallback
      key={key}
      error={toError(routeError)}
      recovery={recovery}
      reset={reset}
      reload={reloadPage}
      landmark={landmark}
    />
  );
}
