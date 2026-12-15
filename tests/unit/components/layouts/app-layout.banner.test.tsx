import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import type { JSX, ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';

import AppLayout from '@/components/layouts/app-layout';
import ShellSlotFactory from '@/routes/shell-slot-factory';
import testI18n from '@tests/i18n/test-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import type { ProtectedOutletContext, ShellBanner } from '@vilnacrm/platform-module/routes';

jest.mock('@vilnacrm/platform-module/ui/ui-footer', () => ({
  __esModule: true,
  default: (): ReactElement => <footer>shell footer</footer>,
}));

jest.mock('@/components/layouts/app-shell-loader', () => ({
  __esModule: true,
  default: {
    load: (): Promise<unknown> =>
      Promise.resolve({ default: (): ReactElement => <nav aria-label="shell">shell</nav> }),
  },
}));

const context: ProtectedOutletContext = { signOut: jest.fn() };

function LowCodesBanner(): JSX.Element {
  return <p>low codes</p>;
}

function DismissBanner(): JSX.Element {
  return <button type="button">dismiss</button>;
}

const mount = async (banner?: ShellBanner): Promise<HTMLElement> => {
  const { container } = render(
    <I18nextProvider i18n={testI18n}>
      <MemoryRouter>
        <Routes>
          <Route element={<Outlet context={context} />}>
            <Route element={<AppLayout banner={banner} />}>
              <Route path="/" element={<h1>page</h1>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>
    </I18nextProvider>
  );
  await screen.findByRole('contentinfo');
  return container;
};

describe('AppLayout banner slot', () => {
  it('renders the banner as the first child of main, before the page', async () => {
    await mount(LowCodesBanner);

    const main = screen.getByRole('main');
    const banner = screen.getByText('low codes');
    expect(main).toContainElement(banner);
    expect(main.innerHTML).toMatch(/^<p>low codes<\/p>/);
    expect(banner.compareDocumentPosition(screen.getByRole('heading', { name: 'page' }))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('leaves main holding only the page when there is no banner', async () => {
    await mount();

    expect(screen.getByRole('main')).toHaveTextContent(/^page$/);
  });

  it('does not move focus to the banner', async () => {
    await mount(DismissBanner);

    expect(screen.getByRole('button', { name: 'dismiss' })).not.toHaveFocus();
  });

  it('reports a banner chunk that fails twice and keeps the shell and page usable', async () => {
    const report = jest.fn();
    const failure = Object.assign(new Error('Loading chunk recovery-codes-banner failed.'), {
      name: 'ChunkLoadError',
    });
    const banner = new ShellSlotFactory(report).banner(() => Promise.reject(failure));

    const container = await mount(banner);

    await waitFor(() => expect(report).toHaveBeenCalledWith('app-shell:banner', failure));
    expect(report).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('navigation', { name: 'shell' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent(/^page$/);
    await expectNoA11yViolations(container);
  });
});
