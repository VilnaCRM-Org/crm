import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';

const currentUserMenuLoader = new ChunkRetryLoader(
  () => import(/* webpackChunkName: "current-user" */ './current-user-menu')
);

export default currentUserMenuLoader;
