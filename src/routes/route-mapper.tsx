import { lazy } from 'react';
import type { RouteObject } from 'react-router';

import RouteError from '@/components/error-boundary/route-error';
import observabilityCore from '@vilnacrm/platform-module/observability';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import ReloadOnceGuard from '@vilnacrm/platform-module/reliability/reload-once-guard';
import ReloadingChunkLoader from '@vilnacrm/platform-module/reliability/reloading-chunk-loader';
import type {
  AppRouteObject,
  PageLoader,
  PageModule,
  ShellChunkFailureHandler,
  ShellChunkSource,
  ShellFailureHandler,
} from '@vilnacrm/platform-module/routes';
import type { FallbackLandmark } from '@vilnacrm/platform-module/ui/error-boundary/types';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';

class RouteMapper {
  private readonly reloadGuard = new ReloadOnceGuard();

  public map(route: AppRouteObject, landmark: FallbackLandmark): RouteObject {
    const loader = this.loaderFor(route);
    const Page = lazy(() => loader.load());
    const element = <Page />;
    const errorElement = <RouteError landmark={landmark} />;
    if (route.index) {
      return { index: true, element, errorElement };
    }
    return { path: route.path, element, errorElement, ...this.nested(route, landmark) };
  }

  public slotFailureReporter(): ShellChunkFailureHandler {
    return (source, error) => this.capture(source, error);
  }

  public chunkFailureReporter(source: ShellChunkSource): ShellFailureHandler {
    return (error) => this.capture(source, error);
  }

  private capture(source: ShellChunkSource, error: unknown): void {
    observabilityCore.captureError(error, { source });
  }

  // Every page chunk is retried once. A public page may then reload the document to pick up a
  // fresh deploy; a protected page may not, because the in-memory auth token would not survive
  // the reload (issue #116) — its second failure goes to the route error boundary instead.
  private loaderFor(route: AppRouteObject): PageLoader {
    const retrying = new ThemedChunkLoader(
      new ChunkRetryLoader<PageModule>(route.load),
      muiThemeShellLoader
    );
    if (route.guard === 'protected') {
      return retrying;
    }
    return new ReloadingChunkLoader(this.reloadKey(route), retrying, this.reloadGuard);
  }

  private reloadKey(route: AppRouteObject): string {
    return route.path ?? 'index';
  }

  private nested(route: AppRouteObject, landmark: FallbackLandmark): { children?: RouteObject[] } {
    if (!route.children?.length) {
      return {};
    }
    return { children: route.children.map((child) => this.map(child, landmark)) };
  }
}

export default new RouteMapper();
