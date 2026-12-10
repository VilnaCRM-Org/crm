import type { MuiThemeShellModule } from '../../types/theme/providers';
import ChunkRetryLoader from '../reliability/chunk-retry-loader';

const muiThemeShellLoader = new ChunkRetryLoader<MuiThemeShellModule>(
  () => import(/* webpackChunkName: "mui-theme" */ './mui-theme-shell')
);

export default muiThemeShellLoader;
