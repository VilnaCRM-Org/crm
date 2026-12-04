import { act, renderHook, waitFor } from '@testing-library/react';
import type { JSX, ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router';

import useSocialCallback from '@auth/hooks/use-social-callback';
import socialCallbackViewMapper from '@auth/utils/social-callback-view-mapper';
import socialSignInNavigator from '@auth/utils/social-sign-in-navigator';

const LINK_FLOW_KEY = 'crm.socialLink.flow';
const mockStart = jest.fn();
const mockComplete = jest.fn();
const mockForwardLink = jest.fn();
const mockLoader = { resolve: jest.fn() };

jest.mock('@auth/hooks/use-auth-provider-loader', () => ({
  __esModule: true,
  default: (): unknown => mockLoader,
}));

interface Landing {
  pathname: string;
  state: unknown;
  type: string;
}

const locations: string[] = [];
const landings: Landing[] = [];

function LocationProbe(): null {
  const { pathname, state } = useLocation();
  const type = useNavigationType();
  locations.push(pathname);
  landings.push({ pathname, state, type });
  return null;
}

let entryCounter = 0;

// Each test opens its own history entry, as a real navigation does; the start relay is keyed by it.
function wrapperFor(path: string, state: unknown): (props: { children: ReactNode }) => JSX.Element {
  entryCounter += 1;
  const key = `entry-${entryCounter}`;
  return function CallbackRoute({ children }: { children: ReactNode }): JSX.Element {
    return (
      <MemoryRouter initialEntries={[{ pathname: path, state, key }]}>
        <Routes>
          <Route path="/auth/callback/:provider" element={<>{children}</>} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );
  };
}

const render = (
  path: string,
  search: string,
  state: unknown = null
): ReturnType<typeof renderHook<ReturnType<typeof useSocialCallback>, unknown>> => {
  window.history.replaceState({ idx: 1 }, '', `${path}${search}`);
  return renderHook(() => useSocialCallback(), { wrapper: wrapperFor(path, state) });
};

describe('useSocialCallback', () => {
  beforeEach(() => {
    locations.length = 0;
    landings.length = 0;
    mockStart.mockReset();
    mockComplete.mockReset();
    mockForwardLink.mockReset();
    mockLoader.resolve.mockReset().mockResolvedValue({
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

  it('opens in the starting view when the router state asks for a start', () => {
    mockLoader.resolve.mockReturnValue(new Promise(() => undefined));

    const { result } = render('/auth/callback/google', '', { socialStart: true });

    expect(result.current.view).toEqual({
      status: 'starting',
      provider: 'google',
      label: 'Google',
    });
  });

  it('treats any other router state as a provider redirect back', () => {
    const { result } = render('/auth/callback/google', '', { socialStart: 'yes' });

    expect(result.current.view).toMatchObject({ status: 'failed', error: 'missing_parameters' });
    expect(mockLoader.resolve).not.toHaveBeenCalled();
  });

  it('strips the query string once the view is decided', () => {
    const strip = jest.spyOn(socialCallbackViewMapper, 'stripQuery');

    render('/auth/callback/google', '?error=access_denied&state=s');

    expect(strip).toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('spends the start marker of its entry, so opening the entry again never starts', async () => {
    mockStart.mockReturnValue({ kind: 'failed', error: 'unavailable' });
    window.history.replaceState({ usr: { socialStart: true }, idx: 1 }, '', '/');
    const open = (): ReturnType<typeof render> =>
      renderHook(() => useSocialCallback(), {
        wrapper: wrapperFor('/auth/callback/google', window.history.state.usr),
      });
    const view = open();
    await waitFor(() => expect(view.result.current.view.status).toBe('failed'));
    view.unmount();

    const { result } = open();

    expect(window.history.state).toEqual({ usr: null, idx: 1 });
    expect(result.current.view).toMatchObject({ status: 'failed', error: 'missing_parameters' });
    expect(result.current.retry).toBeDefined();
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it('leaves for the authorization URL after a successful start', async () => {
    const leave = jest.spyOn(socialSignInNavigator, 'leave').mockImplementation(() => undefined);
    const url = 'http://localhost:8080/api/auth/social/google';
    mockStart.mockReturnValue({ kind: 'redirect', authorizationUrl: url });

    render('/auth/callback/google', '', { socialStart: true });

    await waitFor(() => expect(leave).toHaveBeenCalledWith(url));
    expect(mockStart).toHaveBeenCalledWith('google');
  });

  it('forwards a linking popup redirect to user-service and drops the mark', async () => {
    const leave = jest.spyOn(socialSignInNavigator, 'leave').mockImplementation(() => undefined);
    const url = 'http://localhost:8080/api/auth/social/github/callback?code=c&state=s';
    mockForwardLink.mockReturnValue({ kind: 'redirect', authorizationUrl: url });
    window.sessionStorage.setItem(LINK_FLOW_KEY, 'link');

    const { result } = render('/auth/callback/github', '?code=c&state=s');

    expect(result.current.view).toEqual({ status: 'linking', provider: 'github', label: 'GitHub' });
    expect(window.sessionStorage.getItem(LINK_FLOW_KEY)).toBeNull();
    await waitFor(() => expect(leave).toHaveBeenCalledWith(url));
    expect(mockForwardLink).toHaveBeenCalledWith('github', { code: 'c', state: 's', error: null });
    expect(mockComplete).not.toHaveBeenCalled();
    expect(result.current.retry).toBeUndefined();
  });

  it('signs in when the link mark belongs to no flow value', async () => {
    window.sessionStorage.setItem(LINK_FLOW_KEY, 'other');
    mockComplete.mockReturnValue(new Promise(() => undefined));

    const { result } = render('/auth/callback/github', '?code=c&state=s');

    expect(result.current.view.status).toBe('relaying');
    await waitFor(() => expect(mockComplete).toHaveBeenCalled());
    expect(mockForwardLink).not.toHaveBeenCalled();
  });

  it('relays a code and state, then navigates to the saved page', async () => {
    window.sessionStorage.setItem('crm.socialSignIn.destination', '/orders');
    mockComplete.mockResolvedValue({ kind: 'signed-in' });

    render('/auth/callback/github', '?code=c&state=hook-2');

    await waitFor(() => expect(locations).toContain('/orders'));
    expect(landings.find(({ pathname }) => pathname === '/orders')).toEqual({
      pathname: '/orders',
      state: { focusMain: true },
      type: 'REPLACE',
    });
    expect(mockComplete).toHaveBeenCalledWith(
      'github',
      { code: 'c', state: 'hook-2' },
      expect.any(AbortSignal)
    );
  });

  it('offers no retry for an unknown provider', () => {
    const { result } = render('/auth/callback/myspace', '', { socialStart: true });

    expect(result.current.retry).toBeUndefined();
  });

  it('retries the provider of a failed view', async () => {
    const restart = jest
      .spyOn(socialSignInNavigator, 'restart')
      .mockImplementation(() => undefined);
    mockStart.mockReturnValue({ kind: 'failed', error: 'unavailable' });

    const { result } = render('/auth/callback/github', '', { socialStart: true });
    await waitFor(() => expect(result.current.view.status).toBe('failed'));
    act(() => result.current.retry?.());

    expect(restart).toHaveBeenCalledWith('github', expect.any(Function));
  });

  it('offers no retry while the flow is still pending', () => {
    mockLoader.resolve.mockReturnValue(new Promise(() => undefined));

    const { result } = render('/auth/callback/github', '', { socialStart: true });

    expect(result.current.view.status).toBe('starting');
    expect(result.current.retry).toBeUndefined();
  });
});
