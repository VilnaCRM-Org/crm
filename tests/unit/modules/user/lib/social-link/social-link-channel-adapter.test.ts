import type Adapter from '@/modules/user/lib/social-link/social-link-channel-adapter';
import type { SocialLinkRelayMessage } from '@/modules/user/types/social-link/social-link-callback';
import FakeBroadcastChannel from '@tests/unit/utils/fake-broadcast-channel';
import loadIsolated from '@tests/unit/utils/isolated-module';

const CHANNEL = 'crm.socialLink';
const relay: SocialLinkRelayMessage = { provider: 'google', result: 'linked' };
const FLOW_LIFETIME_MS = 600_000;

describe('socialLinkChannelAdapter', () => {
  let socialLinkChannelAdapter: typeof Adapter;

  beforeEach(async () => {
    socialLinkChannelAdapter = await loadIsolated(
      async () =>
        (await import('@/modules/user/lib/social-link/social-link-channel-adapter')).default
    );
  });

  beforeEach(() => FakeBroadcastChannel.install());
  afterEach(() => {
    jest.useRealTimers();
    FakeBroadcastChannel.uninstall();
  });

  it('posts the relay once on the linking channel and closes it', () => {
    socialLinkChannelAdapter.post(relay);

    expect(FakeBroadcastChannel.opened.map(({ name }) => name)).toEqual([CHANNEL]);
    expect(FakeBroadcastChannel.opened[0]?.posted).toEqual([relay]);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
  });

  it('answers with the result for its own provider and stops listening', async () => {
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    expect(FakeBroadcastChannel.opened[0]?.name).toBe(CHANNEL);
    FakeBroadcastChannel.deliver({ ...relay, result: 'cancelled', extra: 1 }, CHANNEL);

    await expect(reply).resolves.toStrictEqual({ result: 'cancelled' });
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
  });

  it.each([
    ['no result', null],
    ['a missing result', undefined],
    ['a result that is not text', 7],
  ])('answers %s with a null result', async (_name, result) => {
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    FakeBroadcastChannel.deliver({ provider: 'google', result }, CHANNEL);

    await expect(reply).resolves.toStrictEqual({ result: null });
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['a string', 'google'],
    ['another provider', { ...relay, provider: 'github' }],
    ['no provider', { result: 'linked' }],
  ])('keeps listening after %s', async (_name, data) => {
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    FakeBroadcastChannel.deliver(data, CHANNEL);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(false);
    FakeBroadcastChannel.deliver(relay, CHANNEL);

    await expect(reply).resolves.toStrictEqual({ result: 'linked' });
  });

  it('ignores its own provider when it arrives on another channel', async () => {
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    FakeBroadcastChannel.deliver(relay, 'crm.socialSignIn');
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(false);
    FakeBroadcastChannel.deliver(relay, CHANNEL);

    await expect(reply).resolves.toStrictEqual({ result: 'linked' });
  });

  it('answers with the relay the popup posts on the same channel', async () => {
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    socialLinkChannelAdapter.post(relay);

    await expect(reply).resolves.toStrictEqual({ result: 'linked' });
    expect(FakeBroadcastChannel.opened.map(({ closed }) => closed)).toEqual([true, true]);
  });

  it('gives up and stops listening when the attempt ends', async () => {
    const controller = new AbortController();
    const reply = socialLinkChannelAdapter.next('google', controller.signal);

    controller.abort();

    await expect(reply).resolves.toBeNull();
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
  });

  it('answers that the link session ended once user-service no longer keeps the flow', async () => {
    jest.useFakeTimers();
    const settled = jest.fn();
    void socialLinkChannelAdapter.next('google', new AbortController().signal).then(settled);

    jest.advanceTimersByTime(FLOW_LIFETIME_MS - 1);
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(false);
    jest.advanceTimersByTime(1);
    await Promise.resolve();

    expect(settled.mock.calls).toEqual([[{ result: 'link_session_ended' }]]);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
  });

  it('stops the flow deadline once the answer arrives', async () => {
    jest.useFakeTimers();
    const reply = socialLinkChannelAdapter.next('google', new AbortController().signal);

    FakeBroadcastChannel.deliver(relay, CHANNEL);

    await expect(reply).resolves.toStrictEqual({ result: 'linked' });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops the flow deadline when the attempt ends', async () => {
    jest.useFakeTimers();
    const controller = new AbortController();
    const reply = socialLinkChannelAdapter.next('google', controller.signal);

    controller.abort();

    await expect(reply).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('never listens for an attempt that already ended', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(socialLinkChannelAdapter.next('google', controller.signal)).resolves.toBeNull();
    expect(FakeBroadcastChannel.opened).toHaveLength(0);
  });
});
