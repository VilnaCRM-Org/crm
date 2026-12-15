import '@/modules/user/lib/user-text-scrubbers';
import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import type { RouteModule } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

import socialRoutes from './social-routes';

sessionStore.provide(sessionRenewalAdapter);

const authRoutes: RouteModule = {
  id: 'user.auth',
  shell: {
    banner: () =>
      import(/* webpackChunkName: "recovery-codes-banner" */ '../components/recovery-codes-banner'),
  },
  routes: [
    {
      path: USER_ROUTE_PATHS.signUp,
      guard: 'public',
      load: () => import(/* webpackChunkName: "sign-up" */ './sign-up'),
      meta: { titleKey: 'sign_up.title' },
    },
    {
      path: USER_ROUTE_PATHS.signIn,
      guard: 'public',
      load: () => import(/* webpackChunkName: "sign-in" */ './sign-in'),
      meta: { titleKey: 'sign_in.title' },
    },
    {
      path: USER_ROUTE_PATHS.twoFactorChallenge,
      guard: 'public',
      load: () => import(/* webpackChunkName: "two-factor-challenge" */ './two-factor'),
      meta: { titleKey: 'two_factor.title' },
    },
    {
      path: USER_ROUTE_PATHS.passwordRecovery,
      guard: 'public',
      load: () => import(/* webpackChunkName: "reset-password" */ './reset-password'),
      meta: { titleKey: 'password_recovery.title' },
    },
    {
      path: USER_ROUTE_PATHS.passwordReset,
      guard: 'public',
      load: () => import(/* webpackChunkName: "create-new-password" */ './create-new-password'),
      meta: { titleKey: 'password_reset.title' },
    },
    ...socialRoutes.items,
    {
      path: USER_ROUTE_PATHS.confirmEmail,
      guard: 'public',
      load: () => import(/* webpackChunkName: "confirm-email" */ './confirm-email'),
      meta: { titleKey: 'email_token.page_title.confirm_email' },
    },
    {
      path: USER_ROUTE_PATHS.emailChangeConfirm,
      guard: 'public',
      load: () => import(/* webpackChunkName: "email-change-confirm" */ './email-change-confirm'),
      meta: { titleKey: 'email_token.page_title.confirm_email_change' },
    },
    {
      path: USER_ROUTE_PATHS.emailChangeCancel,
      guard: 'public',
      load: () => import(/* webpackChunkName: "email-change-cancel" */ './email-change-cancel'),
      meta: { titleKey: 'email_token.page_title.cancel_email_change' },
    },
  ],
};

export default authRoutes;
