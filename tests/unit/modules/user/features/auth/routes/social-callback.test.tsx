import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type JSX, type ReactNode, StrictMode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';

import SocialCallback from '@auth/routes/social-callback';
import type { SocialProvider } from '@auth/types/social-sign-in/social-provider';
import type {
  SocialSignInOutcome,
  SocialStartOutcome,
} from '@auth/types/social-sign-in/social-sign-in-outcome';
import socialSignInNavigator from '@auth/utils/social-sign-in-navigator';
import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';

const mockStart = jest.fn<SocialStartOutcome, unknown[]>();
const mockForwardLink = jest.fn<SocialStartOutcome, unknown[]>();
const mockComplete = jest.fn<Promise<SocialSignInOutcome>, unknown[]>();
const mockResolve = jest.fn();

// Stable across renders, like the real hook, which keeps its loader in useState.
const mockLoader = { resolve: mockResolve };

jest.mock('@auth/hooks/use-auth-provider-loader', () => ({
  __esModule: true,
  default: (): { resolve: jest.Mock } => mockLoader,
}));

jest.mock('@auth/components/auth-page-layout', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }): JSX.Element => <main>{children}</main>,
}));

const i18n = createLocaleI18n('uk');

const CALLBACK = '/auth/callback/google';
const EXPIRED = 'Спроба входу застаріла або вже використана. Спробуйте ще раз.';
const AUTHORIZE = 'http://localhost:8080/api/auth/social/google';
const LINK_FLOW_KEY = 'crm.socialLink.flow';

let entryCounter = 0;

function ChallengeProbe(): JSX.Element {
  const { state } = useLocation();
  return <h1>challenge page {JSON.stringify(state)}</h1>;
}

// Each visit is its own history entry, as a real navigation is; the relay is keyed by it.
const page = (path: string, state: unknown): JSX.Element => (
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[{ pathname: path, state, key: `entry-${++entryCounter}` }]}>
        <Routes>
          <Route path="/auth/callback/:provider" element={<SocialCallback />} />
          <Route path="/" element={<h1>home page</h1>} />
          <Route path="/orders" element={<h1>orders page</h1>} />
          <Route path="/sign-in/two-factor" element={<ChallengeProbe />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  </StrictMode>
);

let stateCounter = 0;
const nextState = (): string => {
  stateCounter += 1;
  return `state-${stateCounter}`;
};

const visit = (path: string, search = '', state: unknown = null): ReturnType<typeof render> => {
  window.history.replaceState({ idx: 3 }, '', `${path}${search}`);
  return render(page(path, state));
};

const startFlow = (path = CALLBACK): ReturnType<typeof render> =>
  visit(path, '', { socialStart: true });

// A provider redirect back; user-service, not this tab, checks the state against its cookie.
const returnFrom = (
  provider: SocialProvider,
  query: Record<string, string>
): ReturnType<typeof render> => {
  const state = query.state ?? nextState();
  const search = new URLSearchParams({ ...query, state }).toString();
  return visit(`/auth/callback/${provider}`, `?${search}`);
};

describe('SocialCallback page', () => {
  beforeEach(() => {
    mockStart.mockReset();
    mockComplete.mockReset();
    mockForwardLink.mockReset();
    mockResolve.mockReset().mockResolvedValue({
      start: mockStart,
      complete: mockComplete,
      forwardLink: mockForwardLink,
    });
  });

  afterEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    jest.restoreAllMocks();
  });

  describe('starting from a provider button', () => {
    it('leaves once for the user-service start URL', async () => {
      const leave = jest.spyOn(socialSignInNavigator, 'leave').mockImplementation(() => undefined);
      mockStart.mockReturnValue({ kind: 'redirect', authorizationUrl: AUTHORIZE });

      startFlow();

      await waitFor(() => expect(leave).toHaveBeenCalledWith(AUTHORIZE));
      expect(mockStart).toHaveBeenCalledTimes(1);
      expect(mockStart).toHaveBeenCalledWith('google');
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toHaveTextContent('Виконуємо вхід через Google…');
      expect(heading).toHaveStyle({ fontSize: '1.375rem', fontWeight: '700' });
    });

    it('shows a failed start with a retry that starts the same provider again', async () => {
      const restart = jest
        .spyOn(socialSignInNavigator, 'restart')
        .mockImplementation(() => undefined);
      mockStart.mockReturnValue({ kind: 'failed', error: 'unavailable' });

      startFlow('/auth/callback/github');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Не вдалося увійти через GitHub' })
      ).toHaveFocus();
      await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
      expect(restart).toHaveBeenCalledWith('github', expect.any(Function));
    });

    it('shows a start the service could not answer as unavailable', async () => {
      mockStart.mockReturnValue({ kind: 'failed', error: 'unavailable' });

      startFlow();

      expect(await screen.findByText(/зараз не відповідає/)).toBeInTheDocument();
    });
  });

  describe('returning from the provider', () => {
    it('relays code and state once under StrictMode and lands on the saved page', async () => {
      window.sessionStorage.setItem('crm.socialSignIn.destination', '/orders');
      mockComplete.mockResolvedValue({ kind: 'signed-in' });

      returnFrom('google', { code: 'c-1', state: 's-1' });

      expect(await screen.findByRole('heading', { name: 'orders page' })).toBeInTheDocument();
      expect(mockComplete).toHaveBeenCalledTimes(1);
      expect(mockComplete).toHaveBeenCalledWith(
        'google',
        { code: 'c-1', state: 's-1' },
        expect.any(AbortSignal)
      );
    });

    it('strips the code and state from the address bar and keeps the history state', async () => {
      mockComplete.mockResolvedValue({ kind: 'signed-in' });

      returnFrom('google', { code: 'c-1' });

      await screen.findByRole('heading', { name: 'home page' });
      expect(window.location.search).toBe('');
      expect(window.location.pathname).toBe(CALLBACK);
      expect(window.history.state).toEqual({ idx: 3 });
    });

    it('relays a state this tab never saw, since user-service checks it', async () => {
      mockComplete.mockReturnValue(new Promise(() => undefined));

      visit(CALLBACK, '?code=c&state=from-elsewhere');

      await waitFor(() =>
        expect(mockComplete).toHaveBeenCalledWith(
          'google',
          { code: 'c', state: 'from-elsewhere' },
          expect.any(AbortSignal)
        )
      );
    });

    it('announces the sign-in in progress with the provider name', async () => {
      mockComplete.mockReturnValue(new Promise(() => undefined));

      returnFrom('google', { code: 'c' });

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Виконуємо вхід через Google…' })
      ).not.toHaveFocus();
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('Виконуємо вхід через Google…')
      );
      expect(document.title).toContain('Вхід');
    });

    it('shows the mapped error with a retry that restarts the same provider', async () => {
      const restart = jest
        .spyOn(socialSignInNavigator, 'restart')
        .mockImplementation(() => undefined);
      mockComplete.mockResolvedValue({ kind: 'failed', error: 'expired' });

      returnFrom('google', { code: 'c' });

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Не вдалося увійти через Google' })
      ).toHaveFocus();
      expect(await screen.findByText(EXPIRED)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Спробувати ще раз' }));
      expect(restart).toHaveBeenCalledWith('google', expect.any(Function));
    });

    it('hands a 2FA account to the challenge, carrying the saved page as from', async () => {
      window.sessionStorage.setItem('crm.socialSignIn.destination', '/orders?tab=1#top');
      mockComplete.mockResolvedValue({ kind: 'two-factor', pendingSessionId: 'p-1' });

      returnFrom('github', { code: 'c' });

      expect(
        await screen.findByRole('heading', {
          level: 1,
          name: 'challenge page {"from":{"pathname":"/orders","search":"?tab=1","hash":"#top"}}',
        })
      ).toBeInTheDocument();
      expect(mockComplete).toHaveBeenCalledTimes(1);
      expect(window.sessionStorage.getItem('crm.socialSignIn.destination')).toBeNull();
    });

    it('shows a completion the service could not answer as unavailable', async () => {
      mockComplete.mockResolvedValue({ kind: 'failed', error: 'unavailable' });

      returnFrom('google', { code: 'c' });

      expect(await screen.findByText(/зараз не відповідає/)).toBeInTheDocument();
    });

    it('reports the service as unavailable when the auth module cannot load', async () => {
      mockResolve.mockRejectedValue(new Error('chunk failed'));

      returnFrom('google', { code: 'c' });

      expect(await screen.findByText(/зараз не відповідає/)).toBeInTheDocument();
    });

    it('ignores a result that settles after the page unmounted', async () => {
      let settle: (outcome: SocialSignInOutcome) => void = () => undefined;
      mockComplete.mockReturnValue(
        new Promise((resolve) => {
          settle = resolve;
        })
      );
      const { unmount } = returnFrom('google', { code: 'c', state: 'late' });
      await waitFor(() => expect(mockComplete).toHaveBeenCalled());

      unmount();
      await act(async () => settle({ kind: 'failed', error: 'expired' }));

      expect(screen.queryByText(EXPIRED)).not.toBeInTheDocument();
    });
  });

  it('shows a cancelled sign-in without calling user-service', async () => {
    returnFrom('google', { error: 'access_denied' });

    expect(await screen.findByText(/скасовано/)).toBeInTheDocument();
    expect(mockResolve).not.toHaveBeenCalled();
  });

  describe('in the settings linking popup', () => {
    it('forwards the provider redirect to user-service instead of signing in', async () => {
      const leave = jest.spyOn(socialSignInNavigator, 'leave').mockImplementation(() => undefined);
      const forward = 'http://localhost:8080/api/auth/social/github/callback?code=c&state=s';
      mockForwardLink.mockReturnValue({ kind: 'redirect', authorizationUrl: forward });
      window.sessionStorage.setItem(LINK_FLOW_KEY, 'link');

      visit('/auth/callback/github', '?code=c&state=s');

      await waitFor(() => expect(leave).toHaveBeenCalledWith(forward));
      expect(mockForwardLink).toHaveBeenCalledTimes(1);
      expect(mockComplete).not.toHaveBeenCalled();
      expect(window.sessionStorage.getItem(LINK_FLOW_KEY)).toBeNull();
      expect(window.location.search).toBe('');
    });

    it('forwards a provider denial too, so the link page reports it', async () => {
      jest.spyOn(socialSignInNavigator, 'leave').mockImplementation(() => undefined);
      mockForwardLink.mockReturnValue({ kind: 'redirect', authorizationUrl: AUTHORIZE });
      window.sessionStorage.setItem(LINK_FLOW_KEY, 'link');

      visit('/auth/callback/github', '?error=access_denied&state=s');

      await waitFor(() =>
        expect(mockForwardLink).toHaveBeenCalledWith('github', {
          code: null,
          state: 's',
          error: 'access_denied',
        })
      );
      expect(screen.queryByText(/скасовано/)).not.toBeInTheDocument();
    });
  });

  it.each([
    ['no code', '?state=lonely'],
    ['no state', '?code=c'],
    ['no query at all', ''],
  ])('shows missing parameters for %s without calling user-service', async (_label, search) => {
    visit(CALLBACK, search);

    expect(await screen.findByText(/не повернув даних для входу/)).toBeInTheDocument();
    expect(mockResolve).not.toHaveBeenCalled();
  });

  it('refuses an unknown provider segment without echoing it or offering a retry', async () => {
    startFlow('/auth/callback/myspace');

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Не вдалося увійти через цей сервіс'
    );
    expect(screen.queryByText(/myspace/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(mockResolve).not.toHaveBeenCalled();
  });
});
