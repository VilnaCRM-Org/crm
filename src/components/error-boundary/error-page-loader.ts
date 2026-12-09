import type { ErrorPageProps } from '@/components/types/error-page';
import muiThemeShellLoader from '@/providers/mui-theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@/providers/mui-theme/themed-chunk-loader';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

const errorPageLoader = new ThemedChunkLoader<ErrorPageProps>(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "error-page" */ '@/components/error-page')
  ),
  muiThemeShellLoader
);

export default errorPageLoader;
