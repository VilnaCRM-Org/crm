import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

const muiThemeShellLoader = new ChunkRetryLoader(
  () => import(/* webpackChunkName: "mui-theme" */ './mui-theme-shell')
);

export default muiThemeShellLoader;
