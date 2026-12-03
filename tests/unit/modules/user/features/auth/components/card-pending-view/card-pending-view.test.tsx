import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import CardPendingView from '@auth/components/card-pending-view';
import createLocaleI18n from '@tests/unit/utils/create-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';

const i18n = createLocaleI18n('uk');
const MESSAGE = 'Підтверджуємо вашу пошту…';

const renderView = (): ReturnType<typeof render> =>
  render(
    <I18nextProvider i18n={i18n}>
      <main>
        <CardPendingView message={MESSAGE} />
      </main>
    </I18nextProvider>
  );

describe('CardPendingView', () => {
  it('shows the message as an unfocused h1 styled as the auth form title', () => {
    renderView();

    const heading = screen.getByRole('heading', { level: 1, name: MESSAGE });
    expect(heading).not.toHaveFocus();
    expect(heading).toHaveStyle({ fontSize: '1.375rem', fontWeight: '700' });
  });

  it('announces the same message politely once the deferred spinner shows', async () => {
    renderView();

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(MESSAGE));
  });

  it('has no axe violations once the spinner shows', async () => {
    const { container } = renderView();
    await waitFor(() => expect(screen.getByRole('status')).not.toBeEmptyDOMElement());

    await expectNoA11yViolations(container);
  });
});
