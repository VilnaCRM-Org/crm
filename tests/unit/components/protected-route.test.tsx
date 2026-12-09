import { act, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useOutletContext } from 'react-router';

import shellRegistrarSource from '@/config/shell-registrar-source';
import type { ProtectedSessionContext } from '@/routes/types/protected-outlet-context';
import ProtectedRoute from '@auth/components/protected-route';
import { useAuthStore, authActions } from '@auth/stores';
import authSessionProvider from '@auth/stores/auth-session-provider';
import sessionRenewalLoader from '@auth/stores/session-renewal-loader';
import { buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import containerProvider from '@vilnacrm/crm-platform/di/container';
import observabilityCore from '@vilnacrm/crm-platform/observability';
import ChunkRetryLoader from '@vilnacrm/crm-platform/reliability';
import type { RedirectNavigationState } from '@vilnacrm/crm-platform/routes';

function seedToken(token: string | null): void {
  act(() => {
    resetClientStores();
    useAuthStore.setState({ token });
  });
}

function SignInProbe(): JSX.Element {
  const location = useLocation();
  const state = location.state as RedirectNavigationState | null;
  const from = state?.from;
  const target = from ? `${from.pathname}${from.search}${from.hash}` : 'none';
  return (
    <div>
      <p>sign in page from:{target}</p>
      <p>focus main:{String(state?.focusMain)}</p>
      <p>notice:{String(state?.notice)}</p>
    </div>
  );
}

function ContextProbe(): JSX.Element {
  const { twoFactorStatus, setTwoFactorStatus } = useOutletContext<ProtectedSessionContext>();
  const recordEnabled = (): void => setTwoFactorStatus('enabled');
  const recordDisabled = (): void => setTwoFactorStatus('disabled');
  return (
    <div>
      <p>status:{twoFactorStatus}</p>
      <button type="button" onClick={recordEnabled}>
        record enabled
      </button>
      <button type="button" onClick={recordDisabled}>
        record disabled
      </button>
    </div>
  );
}

let lastContext: ProtectedSessionContext | null = null;

function DashboardProbe(): JSX.Element {
  const context = useOutletContext<ProtectedSessionContext>();
  lastContext = context;
  return (
    <div>
      <p>dashboard</p>
      <button type="button" onClick={context.signOut}>
        sign out
      </button>
    </div>
  );
}

const renderWithRouter = (token: string | null, initialEntry = '/'): ReturnType<typeof render> => {
  seedToken(token);
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<DashboardProbe />} />
          <Route path="/status" element={<ContextProbe />} />
        </Route>
        <Route path="/sign-in" element={<SignInProbe />} />
        <Route path="/sign-up" element={<div>sign up page</div>} />
      </Routes>
    </MemoryRouter>
  );
};

const clickSignOut = async (): Promise<void> => {
  const button = screen.getByRole('button', { name: 'sign out' });
  await act(async () => {
    button.click();
  });
};

describe('ProtectedRoute', () => {
  beforeAll(() => containerProvider.use('shell', shellRegistrarSource));

  afterEach(() => {
    act(() => {
      resetClientStores();
    });
    lastContext = null;
    jest.restoreAllMocks();
  });

  it('redirects to /sign-in (not /sign-up) when token is null', () => {
    renderWithRouter(null);

    expect(screen.getByText(/sign in page/)).toBeInTheDocument();
    expect(screen.queryByText('sign up page')).not.toBeInTheDocument();
    expect(screen.queryByText('dashboard')).not.toBeInTheDocument();
  });

  it('preserves the intended location in the redirect state (issue #150)', () => {
    renderWithRouter(null, '/?tab=deals#activity');

    expect(screen.getByText('sign in page from:/?tab=deals#activity')).toBeInTheDocument();
  });

  it('does not ask the sign-in page to focus main for an unauthenticated visit', () => {
    renderWithRouter(null);

    expect(screen.getByText('focus main:false')).toBeInTheDocument();
  });

  it('renders children when token is present', () => {
    renderWithRouter(buildToken());

    expect(screen.getByText('dashboard')).toBeInTheDocument();
    expect(screen.queryByText(/sign in page/)).not.toBeInTheDocument();
  });

  it('hands the protected page the container-free session of the auth store', () => {
    const token = buildToken();
    renderWithRouter(token);

    expect(lastContext?.session).toBe(sessionRenewalLoader);
    expect(lastContext?.session.token()).toBe(token);
  });

  it('explains an ended session when the refresh behind a rejected token is refused', async () => {
    const token = buildToken();
    renderWithRouter(token);
    jest.spyOn(sessionRenewalLoader, 'rejected').mockImplementation(() => {
      authSessionProvider.signOut();
      return Promise.resolve('refused');
    });

    await act(async () => {
      await expect(lastContext?.session.rejected(token)).resolves.toBe('refused');
    });

    expect(screen.getByText('sign in page from:/')).toBeInTheDocument();
    expect(screen.getByText('focus main:true')).toBeInTheDocument();
    expect(screen.getByText('notice:session_ended')).toBeInTheDocument();
  });

  it('signs out through the auth store singleton and hands focus to /sign-in', async () => {
    const logout = jest.spyOn(authActions, 'logout');
    renderWithRouter(buildToken());

    await clickSignOut();

    expect(await screen.findByText('sign in page from:/')).toBeInTheDocument();
    expect(screen.getByText('focus main:true')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(logout.mock.contexts[0]).toBe(authActions);
    expect(useAuthStore.getState().token).toBeNull();
    expect(screen.queryByText('dashboard')).not.toBeInTheDocument();
  });

  it('reports a failed sign-out load and keeps the protected page usable', async () => {
    const error = new Error(buildToken());
    const load = jest.spyOn(ChunkRetryLoader.prototype, 'load').mockRejectedValueOnce(error);
    const captureError = jest
      .spyOn(observabilityCore, 'captureError')
      .mockImplementation(() => undefined);
    const logout = jest.spyOn(authActions, 'logout');
    renderWithRouter(buildToken());

    await clickSignOut();

    expect(load).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(error, { source: 'auth:sign-out' });
    expect(logout).not.toHaveBeenCalled();
    expect(screen.getByText('dashboard')).toBeInTheDocument();

    await clickSignOut();

    expect(await screen.findByText('sign in page from:/')).toBeInTheDocument();
    expect(screen.getByText('focus main:true')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledTimes(1);
  });

  it('forgets the sign-out intent after a failed load', async () => {
    jest.spyOn(ChunkRetryLoader.prototype, 'load').mockRejectedValueOnce(new Error(buildToken()));
    jest.spyOn(observabilityCore, 'captureError').mockImplementation(() => undefined);
    renderWithRouter(buildToken());

    await clickSignOut();

    act(() => {
      resetClientStores();
    });

    expect(screen.getByText('sign in page from:/')).toBeInTheDocument();
    expect(screen.getByText('focus main:true')).toBeInTheDocument();
    expect(screen.getByText('notice:session_ended')).toBeInTheDocument();
  });

  it('explains an ended session when the token turns null without a sign-out click', () => {
    renderWithRouter(buildToken(), '/?tab=deals');

    act(() => {
      resetClientStores();
    });

    expect(screen.getByText('sign in page from:/?tab=deals')).toBeInTheDocument();
    expect(screen.getByText('focus main:true')).toBeInTheDocument();
    expect(screen.getByText('notice:session_ended')).toBeInTheDocument();
  });

  it('shows no notice after a sign-out click', async () => {
    renderWithRouter(buildToken());

    await clickSignOut();

    expect(await screen.findByText('focus main:true')).toBeInTheDocument();
    expect(screen.getByText('notice:undefined')).toBeInTheDocument();
  });

  describe('two-factor status in the outlet context', () => {
    it('hands the page the signed-in status, unknown after boot', () => {
      renderWithRouter(buildToken(), '/status');

      expect(screen.getByText('status:unknown')).toBeInTheDocument();
    });

    it.each(['enabled', 'disabled'] as const)('reads %s from the store', (status) => {
      renderWithRouter(buildToken(), '/status');

      act(() => {
        useAuthStore.setState({ twoFactorStatus: status });
      });

      expect(screen.getByText(`status:${status}`)).toBeInTheDocument();
    });

    it.each([
      ['enabled', 'record enabled'],
      ['disabled', 'record disabled'],
    ] as const)('writes %s into the store with a status-only patch', (status, label) => {
      renderWithRouter(buildToken(), '/status');
      const setState = jest.spyOn(useAuthStore, 'setState');

      act(() => {
        screen.getByRole('button', { name: label }).click();
      });

      expect(setState).toHaveBeenCalledTimes(1);
      expect(setState).toHaveBeenCalledWith({ twoFactorStatus: status });
      expect(useAuthStore.getState().twoFactorStatus).toBe(status);
      expect(screen.getByText(`status:${status}`)).toBeInTheDocument();
    });

    it('leaves the token and the other fields alone when it records a status', () => {
      const token = buildToken();
      renderWithRouter(token, '/status');
      const before = useAuthStore.getState();

      act(() => {
        screen.getByRole('button', { name: 'record enabled' }).click();
      });

      expect(useAuthStore.getState()).toEqual({ ...before, twoFactorStatus: 'enabled' });
      expect(useAuthStore.getState().token).toBe(token);
    });

    it('forgets the status with the token when the session ends', () => {
      renderWithRouter(buildToken(), '/status');
      act(() => {
        screen.getByRole('button', { name: 'record enabled' }).click();
      });

      act(() => {
        resetClientStores();
      });

      expect(useAuthStore.getState().twoFactorStatus).toBe('unknown');
      expect(screen.getByText(/sign in page/)).toBeInTheDocument();
    });

    it('keeps the signOut member beside the status members', () => {
      renderWithRouter(buildToken());

      expect(screen.getByRole('button', { name: 'sign out' })).toBeInTheDocument();
    });
  });

  it('shows no notice on a cold visit', () => {
    renderWithRouter(null);

    expect(screen.getByText('focus main:false')).toBeInTheDocument();
    expect(screen.getByText('notice:undefined')).toBeInTheDocument();
  });

  it('redirects an empty-string token as a cold visit, with no ended-session notice', () => {
    renderWithRouter('');

    expect(screen.getByText(/sign in page/)).toBeInTheDocument();
    expect(screen.queryByText('dashboard')).not.toBeInTheDocument();
    expect(screen.getByText('focus main:false')).toBeInTheDocument();
    expect(screen.getByText('notice:undefined')).toBeInTheDocument();
  });
});
