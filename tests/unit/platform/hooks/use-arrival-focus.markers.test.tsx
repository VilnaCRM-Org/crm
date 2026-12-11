import '@testing-library/jest-dom';
import { act, render, screen, waitFor } from '@testing-library/react';
import { type JSX, useEffect } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';

import useArrivalFocus from '@vilnacrm/platform-module/hooks/use-arrival-focus';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';

function Arrival(): JSX.Element {
  const focusOnArrival = useArrivalFocus();
  const state = useLocation().state as RedirectNavigationState | null;

  return (
    <main ref={focusOnArrival} tabIndex={-1}>
      <output aria-label="state">{JSON.stringify(state)}</output>
    </main>
  );
}

type TestRouter = ReturnType<typeof createMemoryRouter>;

const arriveWith = (state: RedirectNavigationState): TestRouter => {
  const router = createMemoryRouter([{ path: '/sign-in', element: <Arrival /> }], {
    initialEntries: [{ pathname: '/sign-in', state }],
  });
  render(<RouterProvider router={router} />);
  return router;
};

describe('useArrivalFocus one-time markers', () => {
  it('clears focusMain and the notice in one replace and focuses the landmark', async () => {
    const router = arriveWith({ focusMain: true, notice: 'password_reset' });

    await waitFor(() => expect(router.state.location.state).toEqual({ focusMain: false }));
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('keeps the redirect origin while clearing the markers', async () => {
    const router = arriveWith({
      from: { pathname: '/deals' },
      focusMain: true,
      notice: 'password_reset',
    });

    await waitFor(() =>
      expect(router.state.location.state).toEqual({
        from: { pathname: '/deals' },
        focusMain: false,
      })
    );
  });

  it('keeps the newer page and clears abandoned markers on the next visit', async () => {
    const pending = [(): void => void router.navigate('/password-reset')];
    function LeavingArrival(): JSX.Element {
      useEffect(() => pending.pop()?.(), []);
      return <p>sign in</p>;
    }
    function Page(): JSX.Element {
      return (
        <>
          <LeavingArrival />
          <Arrival />
        </>
      );
    }
    const router = createMemoryRouter([
      { path: '/', element: <p>home</p> },
      { path: '/sign-in', element: <Page /> },
      { path: '/password-reset', element: <p>reset</p> },
    ]);
    render(<RouterProvider router={router} />);

    await act(() =>
      router.navigate('/sign-in', {
        state: { from: { pathname: '/deals' }, focusMain: true, notice: 'password_reset' },
      })
    );

    expect(router.state.location).toMatchObject({ pathname: '/password-reset', state: null });
    expect(screen.getByText('reset')).toBeInTheDocument();

    await act(() => router.navigate(-1));

    expect(router.state.location.state).toEqual({
      from: { pathname: '/deals' },
      focusMain: false,
    });
    expect(screen.getByRole('main')).not.toHaveFocus();
  });
});
