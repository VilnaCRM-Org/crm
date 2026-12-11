import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';

const footerLoader = new ThemedChunkLoader(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "ui-footer" */ '@vilnacrm/platform-module/ui/ui-footer')
  ),
  muiThemeShellLoader
);

export default footerLoader;
