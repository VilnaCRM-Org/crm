import type { SignOutContext } from '../../../types/routing/protected-outlet-context';

export interface SignOutState extends SignOutContext {
  readonly signedOut: boolean;
}
