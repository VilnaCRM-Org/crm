import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type JSX, type ReactNode, StrictMode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Link, MemoryRouter, Route, Routes } from 'react-router';

import SocialLinkReturn from '@auth/routes/social-link-return';
import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';
import FakeBroadcastChannel from '@tests/unit/utils/fake-broadcast-channel';

jest.mock('@auth/components/auth-page-layout', () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }): JSX.Element => <main>{children}</main>,
}));

const i18n = createLocaleI18n('uk');

const RETURN = '/auth/social-link';

const visit = (search: string): ReturnType<typeof render> => {
  window.history.replaceState(null, '', `${RETURN}${search}`);
  return render(
    <StrictMode>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[RETURN]}>
          <SocialLinkReturn />
        </MemoryRouter>
      </I18nextProvider>
    </StrictMode>
  );
};

const posted = (): unknown[] => FakeBroadcastChannel.opened.flatMap((channel) => channel.posted);

describe('SocialLinkReturn page', () => {
  beforeEach(() => {
    FakeBroadcastChannel.install();
    jest.spyOn(window, 'close').mockImplementation(() => undefined);
  });

  afterEach(() => {
    FakeBroadcastChannel.uninstall();
    window.history.replaceState(null, '', '/');
    jest.restoreAllMocks();
  });

  it('hands the result to the settings tab once under StrictMode, strips it and closes', () => {
    visit('?social_link=provider_already_linked&provider=google');

    expect(posted()).toStrictEqual([{ provider: 'google', result: 'provider_already_linked' }]);
    expect(window.location.search).toBe('');
    expect(window.close).toHaveBeenCalledTimes(1);
  });

  it('titles the page and focuses its only heading, with what to do next', () => {
    visit('?social_link=linked&provider=github');

    expect(document.title).toContain('Підключення облікового запису');
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(heading).toHaveTextContent('Підключення облікового запису');
    expect(
      screen.getByText(
        'Поверніться до налаштувань, щоб побачити результат. Це вікно можна закрити.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reads the query again for a new history entry on the same route', async () => {
    window.history.replaceState(null, '', `${RETURN}?social_link=linked&provider=google`);
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={[RETURN]}>
          <Routes>
            <Route
              path={RETURN}
              element={
                <>
                  <SocialLinkReturn />
                  <Link to={RETURN}>return again</Link>
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </I18nextProvider>
    );
    expect(posted()).toStrictEqual([{ provider: 'google', result: 'linked' }]);

    window.history.replaceState(
      null,
      '',
      `${RETURN}?social_link=provider_already_linked&provider=github`
    );
    await userEvent.click(screen.getByRole('link', { name: 'return again' }));

    expect(posted()).toStrictEqual([
      { provider: 'google', result: 'linked' },
      { provider: 'github', result: 'provider_already_linked' },
    ]);
    expect(window.location.search).toBe('');
    expect(window.close).toHaveBeenCalledTimes(2);
  });
});
