export interface SocialLinkSessionState {
  readonly token: string | null;
}

export interface SocialLinkSessionEnder {
  endSession(): void;
}

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
