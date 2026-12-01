export interface SocialLinkSessionState {
  readonly token: string | null;
}

export interface SocialLinkSessionEnder {
  currentToken(): string | null;
  endSessionFor(token: string | null): void;
}

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
