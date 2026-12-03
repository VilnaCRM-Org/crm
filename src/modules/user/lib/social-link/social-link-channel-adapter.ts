import type {
  SocialLinkProviderId,
  SocialLinkRelayMessage,
  SocialLinkReply,
  SocialLinkReplySettler,
} from '../../types/social-link/social-link-callback';

const CHANNEL_NAME = 'crm.socialLink';

const LINK_FLOW_LIFETIME_MS = 600_000;

const FLOW_ENDED: SocialLinkReply = { result: 'link_session_ended' };

class SocialLinkChannelAdapter {
  public post(message: SocialLinkRelayMessage): void {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(message);
    channel.close();
  }

  public next(
    provider: SocialLinkProviderId,
    signal: AbortSignal
  ): Promise<SocialLinkReply | null> {
    if (signal.aborted) return Promise.resolve(null);
    return new Promise((resolve) => this.listen(provider, signal, resolve));
  }

  private listen(
    provider: SocialLinkProviderId,
    signal: AbortSignal,
    resolve: SocialLinkReplySettler
  ): void {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    const settle: SocialLinkReplySettler = (reply) => {
      clearTimeout(deadline);
      channel.close();
      resolve(reply);
    };
    const deadline = setTimeout(() => settle(FLOW_ENDED), LINK_FLOW_LIFETIME_MS);
    channel.onmessage = ({ data }: MessageEvent<unknown>): void => {
      const reply = this.replyOf(data, provider);
      if (reply !== null) settle(reply);
    };
    signal.addEventListener('abort', () => settle(null));
  }

  private replyOf(data: unknown, provider: SocialLinkProviderId): SocialLinkReply | null {
    const message = Object(data) as Partial<Record<keyof SocialLinkRelayMessage, unknown>>;
    if (message.provider !== provider) return null;
    return { result: typeof message.result === 'string' ? message.result : null };
  }
}

const socialLinkChannelAdapter = new SocialLinkChannelAdapter();

export default socialLinkChannelAdapter;
