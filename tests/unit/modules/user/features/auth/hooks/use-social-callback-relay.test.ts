import { renderHook, waitFor } from '@testing-library/react';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import useSocialCallbackRelay from '@auth/hooks/use-social-callback-relay';
import type { AuthProviderLoader } from '@auth/stores';
import type {
  SocialCallbackView,
  SocialRelay,
} from '@auth/types/social-sign-in/social-callback-view';
import socialSignInFlowSource from '@auth/utils/social-sign-in-flow-source';

const starting = { status: 'starting', provider: 'google', label: 'Google' } as const;
const relaying = { status: 'relaying', provider: 'github', label: 'GitHub' } as const;
const AUTHORIZE = 'http://localhost:8080/api/auth/social/google';
const FORWARD = 'http://localhost:8080/api/auth/social/github/callback?code=c&state=s';

let keyCounter = 0;
const nextKey = (): string => {
  keyCounter += 1;
  return `key-${keyCounter}`;
};

interface Harness {
  loader: AuthProviderLoader;
  resolve: jest.Mock;
  start: jest.Mock;
  complete: jest.Mock;
  forwardLink: jest.Mock;
}

const harness = (): Harness => {
  const start = jest.fn();
  const complete = jest.fn();
  const forwardLink = jest.fn();
  const resolve = jest.fn().mockResolvedValue({ start, complete, forwardLink });
  const loader = { resolve } as unknown as AuthProviderLoader;
  return { loader, resolve, start, complete, forwardLink };
};

const startRun = (settle: (view: SocialCallbackView) => void): SocialRelay => ({
  kind: 'start',
  key: nextKey(),
  view: starting,
  settle,
});

const linkRun = (settle: (view: SocialCallbackView) => void): SocialRelay => ({
  kind: 'link',
  key: nextKey(),
  view: { status: 'linking', provider: 'github', label: 'GitHub' },
  query: { code: 'c', state: 's', error: null },
  settle,
});

const completeRun = (settle: (view: SocialCallbackView) => void): SocialRelay => ({
  kind: 'complete',
  key: nextKey(),
  view: relaying,
  params: { code: 'c', state: 's' },
  settle,
});

describe('useSocialCallbackRelay', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it('does nothing without a run', () => {
    const { loader, resolve } = harness();

    renderHook(() => useSocialCallbackRelay(loader, null));

    expect(resolve).not.toHaveBeenCalled();
  });

  it('starts through the provider it resolves and settles the leaving view', async () => {
    const { loader, resolve, start } = harness();
    start.mockReturnValue({ kind: 'redirect', authorizationUrl: AUTHORIZE });
    const settle = jest.fn();
    const run = startRun(settle);

    renderHook(() => useSocialCallbackRelay(loader, run));

    await waitFor(() =>
      expect(settle).toHaveBeenCalledWith({
        status: 'leaving',
        label: 'Google',
        authorizationUrl: AUTHORIZE,
      })
    );
    expect(resolve).toHaveBeenCalledWith(AUTH_TOKENS.SocialSignInProvider);
    expect(start).toHaveBeenCalledWith('google');
  });

  it('forwards a linking popup redirect and settles the leaving view', async () => {
    const { loader, forwardLink, complete } = harness();
    forwardLink.mockReturnValue({ kind: 'redirect', authorizationUrl: FORWARD });
    const settle = jest.fn();

    renderHook(() => useSocialCallbackRelay(loader, linkRun(settle)));

    await waitFor(() =>
      expect(settle).toHaveBeenCalledWith({
        status: 'leaving',
        label: 'GitHub',
        authorizationUrl: FORWARD,
      })
    );
    expect(forwardLink).toHaveBeenCalledWith('github', { code: 'c', state: 's', error: null });
    expect(complete).not.toHaveBeenCalled();
  });

  it('completes with the run parameters and settles the outcome view', async () => {
    const { loader, complete } = harness();
    complete.mockResolvedValue({ kind: 'failed', error: 'expired' });
    const settle = jest.fn();
    const run = completeRun(settle);

    renderHook(() => useSocialCallbackRelay(loader, run));

    await waitFor(() =>
      expect(settle).toHaveBeenCalledWith({
        status: 'failed',
        provider: 'github',
        label: 'GitHub',
        error: 'expired',
      })
    );
    expect(complete).toHaveBeenCalledWith(
      'github',
      { code: 'c', state: 's' },
      expect.any(AbortSignal)
    );
  });

  it('settles the unavailable view when the provider cannot load', async () => {
    const { loader, resolve } = harness();
    resolve.mockRejectedValue(new Error('chunk failed'));
    const settle = jest.fn();

    renderHook(() => useSocialCallbackRelay(loader, startRun(settle)));

    await waitFor(() =>
      expect(settle).toHaveBeenCalledWith(expect.objectContaining({ error: 'unavailable' }))
    );
  });

  it('shares one relay between runs with the same key', async () => {
    const { loader, complete } = harness();
    complete.mockResolvedValue({ kind: 'signed-in' });
    jest.spyOn(socialSignInFlowSource, 'takeDestination').mockReturnValue('/');
    const settle = jest.fn();
    const run = completeRun(settle);

    const view = renderHook(() => useSocialCallbackRelay(loader, run));
    const utils = renderHook(() => useSocialCallbackRelay(loader, run));

    await waitFor(() => expect(settle).toHaveBeenCalledTimes(2));
    expect(complete).toHaveBeenCalledTimes(1);
    view.unmount();
    utils.unmount();
  });

  it('starts a fresh relay for the same key once the first one settled', async () => {
    const { loader, start } = harness();
    start.mockReturnValue({ kind: 'failed', error: 'unavailable' });
    const settle = jest.fn();
    const run = startRun(settle);

    const { unmount } = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    unmount();
    renderHook(() => useSocialCallbackRelay(loader, run));

    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
  });

  it('leaves a revisited state to user-service, which answers it as expired', async () => {
    const { loader, complete } = harness();
    complete
      .mockResolvedValueOnce({ kind: 'signed-in' })
      .mockResolvedValueOnce({ kind: 'failed', error: 'expired' });
    const settle = jest.fn();
    const run = completeRun(settle);

    const { unmount } = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    unmount();
    renderHook(() => useSocialCallbackRelay(loader, run));

    await waitFor(() =>
      expect(settle).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'failed', error: 'expired' })
      )
    );
    expect(complete).toHaveBeenCalledTimes(2);
  });

  const signalOf = (mock: jest.Mock): AbortSignal => mock.mock.calls[0]?.at(-1) as AbortSignal;

  const pendingForever = (): Promise<never> => new Promise<never>(() => undefined);

  it('aborts the request only when the last page that shares it is gone', async () => {
    const { loader, complete } = harness();
    complete.mockImplementation(pendingForever);
    const run = completeRun(jest.fn());

    const view = renderHook(() => useSocialCallbackRelay(loader, run));
    const utils = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));

    view.unmount();
    await Promise.resolve();
    expect(signalOf(complete).aborted).toBe(false);

    utils.unmount();
    await Promise.resolve();
    expect(signalOf(complete).aborted).toBe(true);
  });

  it('keeps the request across a StrictMode style remount', async () => {
    const { loader, complete } = harness();
    complete.mockImplementation(pendingForever);
    const run = completeRun(jest.fn());

    renderHook(() => useSocialCallbackRelay(loader, run), { reactStrictMode: true });
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    await Promise.resolve();

    expect(signalOf(complete).aborted).toBe(false);
  });

  it('starts over when an abandoned relay is revisited, whenever the first one ends', async () => {
    const { loader, complete } = harness();
    let finishFirst: (value: unknown) => void = () => undefined;
    complete.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      })
    );
    complete.mockImplementation(pendingForever);
    const run = completeRun(jest.fn());

    const { unmount } = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    unmount();
    await Promise.resolve();
    renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(2));

    finishFirst({ kind: 'aborted' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    renderHook(() => useSocialCallbackRelay(loader, run));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('never counts a page of a settled request against a newer one', async () => {
    const { loader, complete } = harness();
    complete.mockResolvedValueOnce({ kind: 'failed', error: 'expired' });
    complete.mockImplementation(pendingForever);
    const settle = jest.fn();
    const run = completeRun(settle);

    const view = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(complete).toHaveBeenCalledTimes(2));
    view.unmount();
    await Promise.resolve();

    expect((complete.mock.calls[1]?.at(-1) as AbortSignal).aborted).toBe(false);
  });

  it('leaves a settled request alone when its page goes', async () => {
    const { loader, complete } = harness();
    complete.mockResolvedValue({ kind: 'failed', error: 'expired' });
    const settle = jest.fn();

    const run = completeRun(settle);

    const { unmount } = renderHook(() => useSocialCallbackRelay(loader, run));
    await waitFor(() => expect(settle).toHaveBeenCalledTimes(1));
    unmount();
    await Promise.resolve();

    expect(signalOf(complete).aborted).toBe(false);
  });

  it('does not settle after the hook unmounted', async () => {
    const { loader, complete } = harness();
    let finish: (value: unknown) => void = () => undefined;
    complete.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const settle = jest.fn();

    const { unmount } = renderHook(() => useSocialCallbackRelay(loader, completeRun(settle)));
    await waitFor(() => expect(complete).toHaveBeenCalled());
    unmount();
    finish({ kind: 'failed', error: 'generic' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(settle).not.toHaveBeenCalled();
  });
});
