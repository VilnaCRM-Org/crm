import { act, renderHook } from '@testing-library/react';

import useSocialLinkAttempt from '@/modules/user/features/settings/hooks/use-social-link-attempt';
import type { SocialLinkTarget } from '@/modules/user/features/settings/types/social-link';
import FakeBroadcastChannel from '@tests/unit/utils/fake-broadcast-channel';

import {
  buildSocialLinkDeps,
  github,
  google,
  type SocialLinkTestDeps,
} from './social-link-test-deps';

interface FakePopup {
  opener: unknown;
  closed: boolean;
  readonly location: { readonly replace: jest.Mock };
  readonly sessionStorage: { readonly setItem: jest.Mock };
  readonly close: jest.Mock;
}

const CHANNEL = 'crm.socialLink';
const authorizationUrl = 'https://provider.example/authorize';
const started = { kind: 'started', authorizationUrl } as const;
const changed = { kind: 'changed' } as const;
const answered = { provider: 'google', result: 'linked' };

const buildPopup = (): FakePopup => ({
  opener: null,
  closed: false,
  location: { replace: jest.fn() },
  sessionStorage: { setItem: jest.fn() },
  close: jest.fn(),
});

const cancelled = { kind: 'failed', reason: 'cancelled' } as const;

const render = (
  test: SocialLinkTestDeps
): { link: (target: SocialLinkTarget) => Promise<void>; unmount: () => void } => {
  const { result, unmount } = renderHook(() => useSocialLinkAttempt(test.deps));
  return { link: (target) => result.current(target), unmount };
};

const flush = (): Promise<void> => act(async () => undefined);

describe('useSocialLinkAttempt', () => {
  let open: jest.SpyInstance;
  let popup: FakePopup;

  beforeEach(() => {
    FakeBroadcastChannel.install();
    popup = buildPopup();
    open = jest.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    FakeBroadcastChannel.uninstall();
  });

  const begin = async (test: SocialLinkTestDeps): Promise<ReturnType<typeof render>> => {
    test.start.mockResolvedValue(started);
    test.returned.mockReturnValue(changed);
    const view = render(test);
    void view.link(google);
    await flush();
    return view;
  };

  it('opens the popup before it asks for the authorization URL', () => {
    const test = buildSocialLinkDeps();
    test.start.mockReturnValue(new Promise(() => undefined));

    void render(test).link(google);

    expect(open).toHaveBeenCalledTimes(1);
    expect(test.start.mock.calls).toEqual([['google', expect.any(AbortSignal)]]);
    expect(open.mock.invocationCallOrder[0]).toBeLessThan(
      test.start.mock.invocationCallOrder[0] ?? 0
    );
    expect(popup.location.replace).not.toHaveBeenCalled();
    expect(popup.sessionStorage.setItem).not.toHaveBeenCalled();
  });

  it('still sends the popup on when its storage refuses the link mark', async () => {
    popup.sessionStorage.setItem.mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const test = buildSocialLinkDeps();
    await begin(test);

    expect(popup.location.replace.mock.calls).toEqual([[authorizationUrl]]);
  });

  it('sends the popup to the provider while listening, without staying busy', async () => {
    const test = buildSocialLinkDeps();
    await begin(test);

    expect(popup.location.replace.mock.calls).toEqual([[authorizationUrl]]);
    expect(popup.sessionStorage.setItem.mock.calls).toEqual([['crm.socialLink.flow', 'link']]);
    expect(popup.sessionStorage.setItem.mock.invocationCallOrder[0]).toBeLessThan(
      popup.location.replace.mock.invocationCallOrder[0] ?? 0
    );
    expect(popup.close).not.toHaveBeenCalled();
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(false);
    expect(test.hold).toHaveBeenCalledTimes(1);
    expect(test.returned).not.toHaveBeenCalled();
    expect(test.settle).not.toHaveBeenCalled();
  });

  it('reads the result the popup relayed for its provider and settles it', async () => {
    const test = buildSocialLinkDeps();
    await begin(test);

    FakeBroadcastChannel.deliver({ provider: 'google', result: 'cancelled' }, CHANNEL);
    await flush();

    expect(test.returned.mock.calls).toEqual([['cancelled']]);
    expect(test.hold).toHaveBeenCalledTimes(1);
    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: changed }],
    ]);
  });

  it('hands a relay without a result on as null', async () => {
    const test = buildSocialLinkDeps();
    await begin(test);

    FakeBroadcastChannel.deliver({ provider: 'google', result: null }, CHANNEL);
    await flush();

    expect(test.returned.mock.calls).toEqual([[null]]);
  });

  it('closes the popup and stops listening once its answer arrives', async () => {
    const test = buildSocialLinkDeps();
    await begin(test);

    FakeBroadcastChannel.deliver(answered, CHANNEL);
    await flush();

    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
  });

  it('keeps waiting for its answer when the popup reads closed at the provider', async () => {
    const test = buildSocialLinkDeps();
    await begin(test);
    jest.useFakeTimers();
    popup.closed = true;

    jest.advanceTimersByTime(60_000);
    await flush();
    expect(test.settle).not.toHaveBeenCalled();
    expect(popup.close).not.toHaveBeenCalled();
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(false);
    FakeBroadcastChannel.deliver(answered, CHANNEL);
    await flush();

    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: changed }],
    ]);
  });

  it('settles the link session as ended when no answer arrives within the flow', async () => {
    jest.useFakeTimers();
    const test = buildSocialLinkDeps();
    await begin(test);

    jest.advanceTimersByTime(600_000);
    await flush();

    expect(test.returned.mock.calls).toEqual([['link_session_ended']]);
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: changed }],
    ]);
  });

  it('cancels, without leaving, when the popup closed while the link was starting', async () => {
    const test = buildSocialLinkDeps();
    let start: (outcome: unknown) => void = () => undefined;
    test.start.mockReturnValue(new Promise((resolve) => (start = resolve)));
    const pending = render(test).link(google);

    popup.closed = true;
    start(started);
    await pending;

    expect(popup.location.replace).not.toHaveBeenCalled();
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(FakeBroadcastChannel.opened).toHaveLength(0);
    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: cancelled }],
    ]);
  });

  it('closes the popup and settles when the link cannot start', async () => {
    const test = buildSocialLinkDeps();
    const outcome = { kind: 'failed', reason: 'reauthenticate' } as const;
    test.start.mockResolvedValue(outcome);

    await render(test).link(google);

    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(popup.location.replace).not.toHaveBeenCalled();
    expect(FakeBroadcastChannel.opened).toHaveLength(0);
    expect(test.settle.mock.calls).toEqual([[{ target: google, intent: 'linked', outcome }]]);
  });

  it('settles a blocked popup without asking user-service anything', async () => {
    const test = buildSocialLinkDeps();
    open.mockReturnValue(null);

    await render(test).link(google);

    expect(test.start).not.toHaveBeenCalled();
    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: { kind: 'failed', reason: 'blocked' } }],
    ]);
  });

  it('opens nothing while something else is held', async () => {
    const test = buildSocialLinkDeps();
    test.isHeld.mockReturnValue(true);

    await render(test).link(google);

    expect(open).not.toHaveBeenCalled();
    expect(test.settle).not.toHaveBeenCalled();
  });

  it('ends the waiting attempt when another one begins, and settles only the new one', async () => {
    const test = buildSocialLinkDeps();
    const view = await begin(test);
    const second = buildPopup();
    open.mockReturnValue(second as unknown as Window);

    void view.link(github);
    await flush();

    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(second.close).not.toHaveBeenCalled();
    expect(test.start.mock.calls[0]?.[1].aborted).toBe(true);
    FakeBroadcastChannel.deliver(answered, CHANNEL);
    await flush();
    expect(test.returned).not.toHaveBeenCalled();
    FakeBroadcastChannel.deliver({ provider: 'github', result: 'linked' }, CHANNEL);
    await flush();
    expect(test.returned.mock.calls).toEqual([['linked']]);
    expect(test.settle.mock.calls.map(([{ target }]) => target.id)).toEqual(['github']);
  });

  it('settles the newer attempt once when the same provider is tried again', async () => {
    const test = buildSocialLinkDeps();
    const view = await begin(test);
    const second = buildPopup();
    open.mockReturnValue(second as unknown as Window);
    void view.link(google);
    await flush();

    FakeBroadcastChannel.deliver(answered, CHANNEL);
    await flush();

    expect(test.returned.mock.calls).toEqual([['linked']]);
    expect(test.settle.mock.calls).toEqual([
      [{ target: google, intent: 'linked', outcome: changed }],
    ]);
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(second.close).toHaveBeenCalledTimes(1);
  });

  it('closes the popup and stops listening when the card goes away', async () => {
    const test = buildSocialLinkDeps();
    test.start.mockResolvedValue(started);
    const view = render(test);
    const pending = view.link(google);
    await flush();

    view.unmount();

    await expect(pending).resolves.toBeUndefined();
    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(FakeBroadcastChannel.opened[0]?.closed).toBe(true);
    expect(test.returned).not.toHaveBeenCalled();
    expect(test.settle).not.toHaveBeenCalled();
  });

  it('closes the popup when the card goes away during the start', async () => {
    const test = buildSocialLinkDeps();
    let start: (outcome: unknown) => void = () => undefined;
    test.start.mockReturnValue(new Promise((resolve) => (start = resolve)));
    const view = render(test);
    const pending = view.link(google);

    view.unmount();
    start(started);
    await pending;

    expect(popup.close).toHaveBeenCalledTimes(1);
    expect(popup.location.replace).not.toHaveBeenCalled();
    expect(FakeBroadcastChannel.opened).toHaveLength(0);
    expect(test.settle).not.toHaveBeenCalled();
  });

  it('unmounts quietly when nothing was attempted', () => {
    expect(() => render(buildSocialLinkDeps()).unmount()).not.toThrow();
  });
});
