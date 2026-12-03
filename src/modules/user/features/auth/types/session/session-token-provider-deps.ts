import type { StoreApi } from 'zustand';

import type GraphQLSignInProvider from '@auth/data-providers/graphql-sign-in-provider';
import type { RestSignOutRepository, SessionLinkFactory } from '@auth/repositories';
import type { AuthState } from '@auth/types/auth-store';

export interface SessionTokenProviderDeps {
  readonly provider: GraphQLSignInProvider;
  readonly signOutRepository: RestSignOutRepository;
  readonly authStore: StoreApi<AuthState>;
  readonly sessionLink: SessionLinkFactory;
}
