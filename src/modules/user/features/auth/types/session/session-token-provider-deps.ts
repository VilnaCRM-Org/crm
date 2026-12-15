import type GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import type { SessionLinkFactory } from '@auth/repositories';
import type { PlatformSession } from '@vilnacrm/platform-module/session/types';

export interface SessionTokenProviderDeps {
  readonly provider: GraphQLSignInProvider;
  readonly sessionStore: PlatformSession;
  readonly sessionLink: SessionLinkFactory;
}
