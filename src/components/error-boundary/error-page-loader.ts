import type { ErrorPageProps } from '@/components/types/error-page';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import muiThemeShellLoader from '@vilnacrm/crm-platform/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/crm-platform/ui/theme/themed-chunk-loader';

const errorPageLoader = new ThemedChunkLoader<ErrorPageProps>(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "error-page" */ '@/components/error-page')
  ),
  muiThemeShellLoader
);

export default errorPageLoader;
