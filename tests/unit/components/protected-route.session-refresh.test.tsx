import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';

import ProtectedRoute from '@/components/layouts/protected-route';
import { buildToken } from '@tests/builders/primitives';
import resetShellPlatformStores from '@tests/utils/reset-shell-platform-stores';
import sessionStore from '@vilnacrm/platform-module/session';

const FALLBACK_DELAY = 14 * 60_000;

const mountSession = (refreshToken: string | null): jest.Mock => {
  const refresh = jest.fn().mockResolvedValue('refused');
  act(() => {
    resetShellPlatformStores();
    sessionStore.establish({ token: 'opaque-access-token', refreshToken });
    sessionStore.provide({ refresh, signOut: jest.fn().mockResolvedValue(undefined) });
  });
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<p>dashboard</p>} />
        </Route>
        <Route path="/sign-in" element={<p>sign in</p>} />
      </Routes>
    </MemoryRouter>
  );
  return refresh;
};

describe('ProtectedRoute session refresh', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    act(() => {
      resetShellPlatformStores();
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('keeps a protected session alive by refreshing it before the token expires', async () => {
    const refresh = mountSession(buildToken());

    expect(screen.getByText('dashboard')).toBeInTheDocument();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(FALLBACK_DELAY - 1);
    });
    expect(refresh).not.toHaveBeenCalled();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith();
  });

  it('leaves a session without a refresh token to the 401 path', async () => {
    const refresh = mountSession(null);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(4 * FALLBACK_DELAY);
    });

    expect(refresh).not.toHaveBeenCalled();
  });
});
