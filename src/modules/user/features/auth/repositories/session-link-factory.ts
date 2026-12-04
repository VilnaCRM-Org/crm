import { ApolloLink, Observable } from '@apollo/client';
import type { DefaultContext, FetchResult, NextLink, Operation } from '@apollo/client';
import { setContext } from '@apollo/client/link/context';
import { onError } from '@apollo/client/link/error';
import { inject, injectable } from 'tsyringe';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import type { SessionLinkContext } from '@auth/types/session-link-context';
import type { SessionLinkDeps } from '@auth/types/session-link-deps';

@injectable()
export default class SessionLinkFactory {
  private readonly anonymousOperations: ReadonlySet<string | undefined> = new Set([
    'CreateUser',
    'RequestPasswordReset',
    'ConfirmPasswordReset',
    'SignInUser',
    'CompleteTwoFactorUser',
    'RefreshTokenUser',
  ]);

  constructor(@inject(AUTH_TOKENS.SessionLinkDeps) private readonly deps: SessionLinkDeps) {}

  public build(): ApolloLink {
    return ApolloLink.from([this.tokenLink(), this.renewalLink()]);
  }

  public currentToken(): string | null {
    return this.deps.authStore.getState().token;
  }

  public endSessionFor(token: string | null): void {
    if (token !== null && token === this.currentToken()) this.endSession();
  }

  private endSession(): void {
    this.deps.observability.clearUser();
    this.deps.sandboxDemoSession.signOut();
    this.deps.authStore.setState(this.deps.signedOut);
  }

  private tokenLink(): ApolloLink {
    return setContext((operation, previousContext: DefaultContext) => {
      const { token } = this.deps.authStore.getState();
      if (token === null || this.anonymousOperations.has(operation.operationName)) return {};
      return this.authorized(token, previousContext);
    });
  }

  private renewalLink(): ApolloLink {
    return onError(({ operation, networkError, forward }) => {
      const { reason } = this.deps.errors.normalize({ networkError });
      if (reason !== 'unauthenticated' || !this.carriesCurrentToken(operation)) return undefined;
      return this.renewed(operation, forward, networkError);
    });
  }

  private renewed(
    operation: Operation,
    forward: NextLink,
    networkError: unknown
  ): Observable<FetchResult> {
    return new Observable<FetchResult>((observer) => {
      void this.deps.session.rejected(this.currentToken()).then((kind) => {
        const token = this.currentToken();
        if (kind !== 'refreshed' || token === null) return observer.error(networkError);
        operation.setContext((context: DefaultContext) => this.authorized(token, context));
        return forward(operation).subscribe(observer);
      });
    });
  }

  private authorized(token: string, { headers }: DefaultContext): DefaultContext {
    return { sessionToken: token, headers: { ...headers, Authorization: `Bearer ${token}` } };
  }

  private carriesCurrentToken(operation: Operation): boolean {
    const { sessionToken }: SessionLinkContext = operation.getContext();
    return sessionToken === this.currentToken();
  }
}
