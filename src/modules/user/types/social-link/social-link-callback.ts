export type SocialLinkProviderId = 'google' | 'facebook' | 'github' | 'twitter';

export interface SocialLinkRelayMessage {
  readonly provider: string | null;
  readonly result: string | null;
}

export interface SocialLinkReply {
  readonly result: string | null;
}

export type SocialLinkLocation = Pick<Location, 'replace'>;

export type SocialLinkStorage = Pick<Storage, 'setItem'>;

export interface SocialLinkWindow {
  readonly location: SocialLinkLocation;
  readonly sessionStorage: SocialLinkStorage;
  readonly closed: boolean;
  close(): void;
}

export type SocialLinkReplySettler = (reply: SocialLinkReply | null) => void;
