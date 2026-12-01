export interface SocialLinkSessionState {
  readonly token: string | null;
}

export interface SocialLinkSession {
  getState(): SocialLinkSessionState;
}
