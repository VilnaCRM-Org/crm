import type { SignOutContext } from '@vilnacrm/crm-platform/routes';

export interface SignOutState extends SignOutContext {
  readonly signedOut: boolean;
}
