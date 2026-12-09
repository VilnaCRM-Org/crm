import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';

import ProtectedRoute from '@/components/layouts/protected-route';
import AUTH_TOKENS from '@/modules/user/config/tokens';
import sessionRenewalProvider from '@/platform/features/session/utils/session-renewal-provider';
import sessionRenewalAdapter from '@auth/data-providers/session-renewal-adapter';
import { AuthProviderLoader } from '@auth/stores';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import sessionStore from '@vilnacrm/crm-platform/session';

const FALLBACK_DELAY = 14 * 60_000;

const mountSession = (refreshToken: string | null): jest.Mock => {
  const refresh = jest.fn().mockResolvedValue({ kind: 'refused' });
  jest.spyOn(AuthProviderLoader.prototype, 'resolve').mockResolvedValue({ refresh });
  act(() => {
    resetClientStores();
    sessionStore.establish({ token: 'opaque-access-token', refreshToken });
    sessionStore.provide(sessionRenewalAdapter);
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
      resetClientStores();
    });
    sessionRenewalProvider.provide(null);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('keeps a protected session alive by refreshing it before the token expires', async () => {
    const refresh = mountSession(buildToken());

    expect(screen.getByText('dashboard')).toBeInTheDocument();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(FALLBACK_DELAY);
    });

    expect(AuthProviderLoader.prototype.resolve).toHaveBeenCalledWith(
      AUTH_TOKENS.SessionTokenProvider
    );
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('leaves a session without a refresh token to the 401 path', async () => {
    const refresh = mountSession(null);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(4 * FALLBACK_DELAY);
    });

    expect(refresh).not.toHaveBeenCalled();
  });
});
