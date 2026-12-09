import muiThemeShellLoader from '@/providers/mui-theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@/providers/mui-theme/themed-chunk-loader';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

const footerLoader = new ThemedChunkLoader(
  new ChunkRetryLoader(() => import(/* webpackChunkName: "ui-footer" */ '@/components/ui-footer')),
  muiThemeShellLoader
);

export default footerLoader;
