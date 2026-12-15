import type { InjectionToken } from 'tsyringe';

export interface SessionRenewalResolver {
  resolve<T>(token: InjectionToken<T>): Promise<T>;
}

export interface SessionRenewalTokens {
  readonly SessionTokenProvider: symbol;
  readonly RestSignOutRepository: symbol;
}

export interface SessionRenewalDeps {
  readonly resolver: () => Promise<SessionRenewalResolver>;
  readonly tokens: () => Promise<SessionRenewalTokens>;
}
