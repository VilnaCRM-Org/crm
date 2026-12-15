import { renderHook } from '@testing-library/react';
import * as React from 'react';

import type RedirectStateHook from '@/platform/features/session/hooks/use-session-redirect-state';
import loadIsolated from '@tests/unit/utils/isolated-module';

import { buildToken } from '../../../utils/builders';

let useSessionRedirectState: typeof RedirectStateHook;

describe('useSessionRedirectState', () => {
  beforeEach(async () => {
    useSessionRedirectState = await loadIsolated(async () => {
      jest.doMock('react', () => React);
      return (await import('@/platform/features/session/hooks/use-session-redirect-state')).default;
    });
  });

  it('asks for no focus and no notice on a cold visit', () => {
    const { result } = renderHook(() => useSessionRedirectState(null, false));

    expect(result.current).toStrictEqual({ focusMain: false });
  });

  it('hands focus to main without a notice after a sign-out click', () => {
    const { result } = renderHook(() => useSessionRedirectState(null, true));

    expect(result.current).toStrictEqual({ focusMain: true });
  });

  it('keeps the sign-out arrival even while the token is still set', () => {
    const { result } = renderHook(() => useSessionRedirectState(buildToken(), true));

    expect(result.current).toStrictEqual({ focusMain: true });
  });

  it('explains an ended session when a mounted token turns null without a click', () => {
    const token = buildToken();
    const { result, rerender } = renderHook(
      ({ current }: { current: string | null }) => useSessionRedirectState(current, false),
      { initialProps: { current: token as string | null } }
    );

    rerender({ current: null });

    expect(result.current).toStrictEqual({ focusMain: true, notice: 'session_ended' });
  });

  it('treats an empty-string token as no session, like the route guard does', () => {
    const { result, rerender } = renderHook(
      ({ current }: { current: string | null }) => useSessionRedirectState(current, false),
      { initialProps: { current: '' as string | null } }
    );

    rerender({ current: null });

    expect(result.current).toStrictEqual({ focusMain: false });
  });

  it('never marks a cold visit as an ended session after re-rendering', () => {
    const { result, rerender } = renderHook(() => useSessionRedirectState(null, false));

    rerender();

    expect(result.current).toStrictEqual({ focusMain: false });
  });
});
