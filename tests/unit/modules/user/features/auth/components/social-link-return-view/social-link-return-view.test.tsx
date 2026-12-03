import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import SocialLinkReturnView from '@auth/components/social-link-return-view';
import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

const i18n = createLocaleI18n('uk');

const renderView = (): ReturnType<typeof render> =>
  render(
    <I18nextProvider i18n={i18n}>
      <main>
        <SocialLinkReturnView />
      </main>
    </I18nextProvider>
  );

describe('SocialLinkReturnView', () => {
  it('focuses its heading on mount and keeps it out of the tab order', () => {
    renderView();

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Підключення облікового запису',
    });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('styles the heading as the auth form title', () => {
    renderView();

    expect(screen.getByRole('heading', { level: 1 })).toHaveStyle({
      fontSize: '1.375rem',
      fontWeight: '700',
    });
  });

  it('tells the user to return to the settings tab', () => {
    renderView();

    expect(
      screen.getByText(
        'Поверніться до налаштувань, щоб побачити результат. Це вікно можна закрити.'
      )
    ).toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = renderView();

    await expectNoA11yViolations(container);
  });
});
