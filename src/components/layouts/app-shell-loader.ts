import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';
import muiThemeShellLoader from '@vilnacrm/platform-module/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/platform-module/ui/theme/themed-chunk-loader';
import type { UIAppShellProps } from '@vilnacrm/platform-module/ui/types';

const appShellLoader = new ThemedChunkLoader<UIAppShellProps>(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "ui-app-shell" */ '@/components/ui-app-shell')
  ),
  muiThemeShellLoader
);

export default appShellLoader;
