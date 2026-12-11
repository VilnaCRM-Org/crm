// @jest-environment jsdom

import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import sandboxDemoSessionProvider from '@/modules/user/lib/sandbox/sandbox-demo-session-provider';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import TwoFactorChallenge from '@auth/routes/two-factor';
import type { AuthProviderLoader } from '@auth/stores';
import authSessionProvider from '@auth/stores/auth-session-provider';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import signInSubmitProcessor from '@auth/utils/sign-in-submit-processor';
import { buildEmail, buildPassword, buildPendingSessionId, buildToken } from '@tests/builders';
import { resetClientStores } from '@tests/utils/reset-client-stores';
import seedSessionToken from '@tests/utils/seed-session-token';
import { PLATFORM_ROUTE_PATHS } from '@vilnacrm/platform-module/routes';
import sessionStore from '@vilnacrm/platform-module/session';

const mockLoadSection = jest.fn();
const mockLayout = jest.fn();

jest.mock('@auth/routes/two-factor/form-section-loader', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ load: (): unknown => mockLoadSection() })),
}));

jest.mock('@auth/components/recovery-page-layout', () => ({
  __esModule: true,
  default: ({ titleKey, children }: { titleKey: string; children: ReactNode }): JSX.Element => {
    mockLayout(titleKey);
    return <main>{children}</main>;
  },
}));

const completeChallenge = (): void => {
  useAuthStore.setState({ pendingSessionId: null });
  seedSessionToken(buildToken());
};

function Probe(): JSX.Element {
  const { pathname, search, state } = useLocation();
  const navigationType = useNavigationType();
  return <p>{`${pathname}${search}|${JSON.stringify(state)}|${navigationType}`}</p>;
}

const mount = (state: object | null = null): ReturnType<typeof render> =>
  render(
    <MemoryRouter initialEntries={[{ pathname: USER_ROUTE_PATHS.twoFactorChallenge, state }]}>
      <Routes>
        <Route path={USER_ROUTE_PATHS.twoFactorChallenge} element={<TwoFactorChallenge />} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>
  );

describe('TwoFactorChallenge page', () => {
  beforeEach(() => {
    resetClientStores();
    mockLoadSection.mockReset();
    mockLayout.mockReset();
    mockLoadSection.mockResolvedValue({ default: () => <p>challenge section</p> });
  });

  it('renders the lazy section in the recovery layout when a session is pending', async () => {
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });

    mount();

    expect(await screen.findByText('challenge section')).toBeInTheDocument();
    expect(mockLayout).toHaveBeenCalledWith('two_factor.title');
    expect(mockLoadSection).toHaveBeenCalledTimes(1);
  });

  it.each([[null], [{ from: { pathname: '/boards' } }]])(
    'replaces the entry with sign-in, no notice and no section load, without a session (state %j)',
    async (state) => {
      mount(state);

      expect(
        await screen.findByText(`${USER_ROUTE_PATHS.signIn}|null|REPLACE`)
      ).toBeInTheDocument();
      expect(mockLoadSection).not.toHaveBeenCalled();
      expect(mockLayout).not.toHaveBeenCalled();
    }
  );

  it('sends a signed-in visitor without a session to sign-in as well', async () => {
    seedSessionToken(buildToken());

    mount();

    expect(await screen.findByText(`${USER_ROUTE_PATHS.signIn}|null|REPLACE`)).toBeInTheDocument();
  });

  it('renders nothing and proceeds to the from target when the challenge completes', async () => {
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });
    const from = { pathname: '/deals', search: '?tab=open' };
    mount({ from });
    await screen.findByText('challenge section');

    act(() => completeChallenge());

    const landed = await screen.findByText(/^\/deals\?tab=open\|/);
    expect(landed).toHaveTextContent('{"focusMain":true}');
    expect(screen.queryByText('challenge section')).not.toBeInTheDocument();
  });

  it('proceeds home after a sign-in challenge issued while an earlier token was held', async () => {
    seedSessionToken(buildToken());
    twoFactorStatusStore.record('enabled');
    const pendingSessionId = buildPendingSessionId();
    const login = jest.fn().mockResolvedValue({
      ok: true,
      value: { kind: 'challenge', email: buildEmail(), pendingSessionId },
    });
    const resolve = jest.fn().mockResolvedValue({ login, loginSettled: jest.fn() });
    await signInSubmitProcessor.run(
      {
        loader: { resolve } as unknown as AuthProviderLoader,
        store: useAuthStore,
        demoSession: sandboxDemoSessionProvider,
        session: authSessionProvider,
        sessionStore,
        signedOut: CLEARED_AUTH_STATE,
        twoFactorStatus: twoFactorStatusStore,
      },
      { email: buildEmail(), password: buildPassword() },
      new AbortController().signal
    );
    expect(useAuthStore.getState()).toMatchObject({ pendingSessionId });
    expect(twoFactorStatusStore.status()).toBe('unknown');
    expect(sessionStore.token()).toBeNull();
    mount();
    await screen.findByText('challenge section');

    act(() => completeChallenge());

    expect(
      await screen.findByText(`${PLATFORM_ROUTE_PATHS.home}|{"focusMain":true}|REPLACE`)
    ).toBeInTheDocument();
  });

  it('goes straight to the from target without passing through sign-in on completion', async () => {
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });
    const router = createMemoryRouter(
      [
        { path: USER_ROUTE_PATHS.twoFactorChallenge, element: <TwoFactorChallenge /> },
        { path: '*', element: <Probe /> },
      ],
      {
        initialEntries: [
          {
            pathname: USER_ROUTE_PATHS.twoFactorChallenge,
            state: { from: { pathname: '/deals' } },
          },
        ],
      }
    );
    const visited: string[] = [];
    router.subscribe((routerState) => visited.push(routerState.location.pathname));
    render(<RouterProvider router={router} />);
    await screen.findByText('challenge section');

    act(() => completeChallenge());

    expect(await screen.findByText('/deals|{"focusMain":true}|REPLACE')).toBeInTheDocument();
    expect(visited).toEqual(['/deals']);
  });

  it('sends the visitor to sign-in when the pending session ends without a token', async () => {
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });
    mount();
    await screen.findByText('challenge section');

    act(() => useAuthStore.setState({ pendingSessionId: null }));

    expect(await screen.findByText(`${USER_ROUTE_PATHS.signIn}|null|REPLACE`)).toBeInTheDocument();
  });

  it('proceeds to the home route when the challenge arrived without a from target', async () => {
    useAuthStore.setState({ pendingSessionId: buildPendingSessionId() });
    mount();
    await screen.findByText('challenge section');

    act(() => completeChallenge());

    expect(
      await screen.findByText(`${PLATFORM_ROUTE_PATHS.home}|{"focusMain":true}|REPLACE`)
    ).toBeInTheDocument();
  });
});
