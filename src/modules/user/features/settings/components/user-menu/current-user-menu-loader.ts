import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';

const currentUserMenuLoader = new ChunkRetryLoader(
  () => import(/* webpackChunkName: "current-user" */ './current-user-menu')
);

export default currentUserMenuLoader;
