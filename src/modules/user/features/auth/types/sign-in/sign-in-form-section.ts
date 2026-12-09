import type { PostLoginRedirect } from '@auth/types/sign-in/post-login-redirect';
import type { ArrivalNotice } from '@vilnacrm/crm-platform/routes';

export interface SignInFormSectionProps {
  readonly notice: ArrivalNotice | null;
  readonly postLogin: PostLoginRedirect;
}
