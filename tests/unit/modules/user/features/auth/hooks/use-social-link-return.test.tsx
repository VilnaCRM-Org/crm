import { render, renderHook } from '@testing-library/react';
import { type JSX, useEffect } from 'react';

import useSocialLinkReturn from '@auth/hooks/use-social-link-return';
import FakeBroadcastChannel from '@tests/unit/utils/fake-broadcast-channel';

const RETURN = '/auth/social-link';

const posted = (): unknown[] => FakeBroadcastChannel.opened.flatMap((channel) => channel.posted);

function SearchProbe({ seen }: { seen: string[] }): null {
  useEffect(() => {
    seen.push(window.location.search);
  }, [seen]);
  return null;
}

function ReturningPopup({ seen }: { seen: string[] }): JSX.Element {
  useSocialLinkReturn();
  return <SearchProbe seen={seen} />;
}

describe('useSocialLinkReturn', () => {
  let close: jest.SpyInstance;

  beforeEach(() => {
    FakeBroadcastChannel.install();
    close = jest.spyOn(window, 'close').mockImplementation(() => undefined);
    window.history.replaceState({ idx: 2 }, '', `${RETURN}?social_link=linked&provider=github`);
  });

  afterEach(() => {
    close.mockRestore();
    FakeBroadcastChannel.uninstall();
    window.history.replaceState(null, '', '/');
  });

  it('posts the result once for its provider, strips the query and closes the window', () => {
    const { rerender } = renderHook(() => useSocialLinkReturn());
    rerender();

    expect(posted()).toStrictEqual([{ provider: 'github', result: 'linked' }]);
    expect(window.location.pathname).toBe(RETURN);
    expect(window.location.search).toBe('');
    expect(window.history.state).toStrictEqual({ idx: 2 });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('posts and closes once under StrictMode, whose effects run twice', () => {
    renderHook(() => useSocialLinkReturn(), { reactStrictMode: true });

    expect(posted()).toStrictEqual([{ provider: 'github', result: 'linked' }]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('strips the query before the first paint, ahead of every passive effect', () => {
    const seen: string[] = [];

    render(<ReturningPopup seen={seen} />);

    expect(seen).toEqual(['']);
  });

  it('hands over a missing result and provider as null', () => {
    window.history.replaceState(null, '', `${RETURN}?code=other`);

    renderHook(() => useSocialLinkReturn());

    expect(posted()).toStrictEqual([{ provider: null, result: null }]);
    expect(window.location.search).toBe('');
  });

  it('reads the query once, not again after it was stripped', () => {
    const { rerender } = renderHook(() => useSocialLinkReturn());
    window.history.replaceState(null, '', `${RETURN}?social_link=cancelled&provider=google`);

    rerender();

    expect(posted()).toStrictEqual([{ provider: 'github', result: 'linked' }]);
  });
});
