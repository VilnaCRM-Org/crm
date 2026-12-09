import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import muiThemeShellLoader from '@vilnacrm/crm-platform/ui/theme/mui-theme-shell-loader';
import ThemedChunkLoader from '@vilnacrm/crm-platform/ui/theme/themed-chunk-loader';
import type { UIAppShellProps } from '@vilnacrm/crm-platform/ui/types';

const appShellLoader = new ThemedChunkLoader<UIAppShellProps>(
  new ChunkRetryLoader(
    () => import(/* webpackChunkName: "ui-app-shell" */ '@/components/ui-app-shell')
  ),
  muiThemeShellLoader
);

export default appShellLoader;
