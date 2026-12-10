import type { ErrorPageProps } from '@/components/types/error-page';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';

const errorPageLoader = new ThemedChunkLoader<ErrorPageProps>(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "error-page" */ '@/components/error-page')
  ),
  muiThemeShellLoader
);

export default errorPageLoader;
