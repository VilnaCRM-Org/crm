import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import muiThemeShellLoader from '@vilnacrm/crm-platform/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/crm-platform/ui/theme/themed-chunk-loader';

const footerLoader = new ThemedChunkLoader(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "ui-footer" */ '@vilnacrm/crm-platform/ui/ui-footer')
  ),
  muiThemeShellLoader
);

export default footerLoader;
