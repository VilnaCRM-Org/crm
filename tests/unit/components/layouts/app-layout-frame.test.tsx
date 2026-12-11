import { render, screen, waitFor } from '@testing-library/react';
import type { JSX, ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';

import AppLayoutFrame from '@/components/layouts/app-layout-frame';
import type { AppShellModuleLoader } from '@/components/types/layouts/app-layout-frame';
import testI18n from '@tests/i18n/test-i18n';
import type { ShellBanner, ShellFailureHandler, ShellSlot } from '@vilnacrm/platform-module/routes';
import type { UIAppShellProps } from '@vilnacrm/platform-module/ui/types';

jest.mock('@/components/layouts/footer-loader', () => ({
  __esModule: true,
  default: { load: (): Promise<unknown> => new Promise(() => undefined) },
}));

function LoadedShell({
  signOut,
  userMenu: UserMenu,
  notifications: Notifications,
}: UIAppShellProps): ReactElement {
  return (
    <header>
      <button type="button" onClick={signOut}>
        shell sign out
      </button>
      {UserMenu === undefined ? null : (
        <UserMenu layout="desktop" signOut={signOut} onAvatar={jest.fn()} />
      )}
      {Notifications === undefined ? null : (
        <Notifications layout="desktop" signOut={signOut} onAvatar={jest.fn()} />
      )}
    </header>
  );
}

function StubNotifications(): JSX.Element {
  return <span>notifications slot</span>;
}

function StubUserMenu(): JSX.Element {
  return <span>user menu</span>;
}

function StubBanner(): JSX.Element {
  return <p>banner slot</p>;
}

const loaderOf = (load: AppShellModuleLoader['load']): AppShellModuleLoader => ({ load });

function renderFrame(
  shellLoader: AppShellModuleLoader,
  onShellFailure?: ShellFailureHandler,
  userMenu?: ShellSlot,
  notifications?: ShellSlot,
  banner?: ShellBanner
): { signOut: jest.Mock } {
  const signOut = jest.fn();
  render(
    <I18nextProvider i18n={testI18n}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={{ signOut }} />}>
            <Route
              element={
                <AppLayoutFrame
                  shellLoader={shellLoader}
                  onShellFailure={onShellFailure}
                  userMenu={userMenu}
                  notifications={notifications}
                  banner={banner}
                />
              }
            >
              <Route path="/" element={<h1>Welcome</h1>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  );

  return { signOut };
}

const shellPlaceholders = (): HTMLElement[] =>
  screen
    .queryAllByRole('generic', { hidden: true })
    .filter((element) => element.getAttribute('aria-hidden') === 'true')
    .filter((element) => window.getComputedStyle(element).minHeight !== '4.125rem');

describe('AppLayoutFrame', () => {
  it('holds the two shell placeholders while the shell loader has not settled', () => {
    const load = jest.fn((): Promise<never> => new Promise(() => undefined));

    renderFrame(loaderOf(load));

    expect(shellPlaceholders()).toHaveLength(2);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('Welcome');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the placeholders and reports the failure when the shell loader rejects', async () => {
    const failure = new Error('Loading chunk ui-app-shell failed.');
    const onShellFailure = jest.fn();

    renderFrame(
      loaderOf(() => Promise.reject(failure)),
      onShellFailure
    );
    await waitFor(() => expect(onShellFailure).toHaveBeenCalledTimes(1));

    expect(onShellFailure).toHaveBeenCalledWith(failure);
    expect(shellPlaceholders()).toHaveLength(2);
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('Welcome');
  });

  it('renders the loaded shell with the outlet sign-out and the user-menu slot', async () => {
    const { signOut } = renderFrame(
      loaderOf(() => Promise.resolve({ default: LoadedShell })),
      undefined,
      StubUserMenu
    );

    const button = await screen.findByRole('button', { name: 'shell sign out' });
    button.click();

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('banner')).toHaveTextContent('user menu');
    expect(shellPlaceholders()).toHaveLength(0);
  });

  it('renders the loaded shell with the notifications slot', async () => {
    renderFrame(
      loaderOf(() => Promise.resolve({ default: LoadedShell })),
      undefined,
      undefined,
      StubNotifications
    );

    expect(await screen.findByRole('banner')).toHaveTextContent('notifications slot');
    expect(screen.getByRole('banner')).not.toHaveTextContent('user menu');
  });

  it('renders the banner slot first inside main, above the page', () => {
    const load = jest.fn((): Promise<never> => new Promise(() => undefined));

    renderFrame(loaderOf(load), undefined, undefined, undefined, StubBanner);

    expect(screen.getByRole('main')).toHaveTextContent(/^banner slotWelcome$/u);
  });

  it('renders nothing above the page when no module declares a banner', () => {
    const load = jest.fn((): Promise<never> => new Promise(() => undefined));

    renderFrame(loaderOf(load));

    expect(screen.getByRole('main')).toHaveTextContent(/^Welcome$/u);
    expect(screen.queryByText('banner slot')).not.toBeInTheDocument();
  });
});
