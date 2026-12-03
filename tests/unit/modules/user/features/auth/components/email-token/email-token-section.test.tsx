import '@testing-library/jest-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSX } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import EmailTokenSection from '@auth/components/email-token/email-token-section';
import useEmailTokenRun from '@auth/hooks/use-email-token-run';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import createEmailTokenLocaleI18n from '@tests/unit/utils/create-email-token-locale-i18n';
import expectNoA11yViolations from '@tests/utils/a11y/expect-no-a11y-violations';
import { resetClientStores } from '@tests/utils/reset-client-stores';

jest.mock('@auth/hooks/use-email-token-run', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('@auth/assets/chevron-left.svg', () => ({
  __esModule: true,
  ReactComponent: (): JSX.Element => <svg />,
}));

const mockUseRun = useEmailTokenRun as jest.Mock;
const i18n = createEmailTokenLocaleI18n('uk');

const renderSection = (
  action: EmailTokenAction,
  outcome: EmailTokenOutcome | null,
  retry: jest.Mock = jest.fn()
): ReturnType<typeof render> => {
  mockUseRun.mockReturnValue({ outcome, retry });
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <main>
          <EmailTokenSection action={action} />
        </main>
      </MemoryRouter>
    </I18nextProvider>
  );
};

describe('EmailTokenSection', () => {
  beforeEach(() => resetClientStores());
  afterEach(() => {
    jest.clearAllMocks();
    act(() => resetClientStores());
  });

  it('runs the action it is given and shows its pending message', () => {
    renderSection('cancel_email_change', null);

    expect(mockUseRun).toHaveBeenCalledWith('cancel_email_change');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: i18n.t('email_token.cancel_email_change.pending'),
      })
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows a settled result with its next step and no back control', async () => {
    renderSection('confirm_email', { kind: 'redeemed' });

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: i18n.t('email_token.confirm_email.redeemed.title'),
      })
    ).toHaveFocus();
    expect(
      screen.getByRole('link', { name: i18n.t('email_token.actions.sign_in') })
    ).toHaveAttribute('href', '/sign-in');
    expect(
      screen.queryByRole('link', { name: i18n.t('password_recovery.back') })
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(i18n.t('email_token.confirm_email.redeemed.body'))
    ).toBeInTheDocument();
  });

  it('adds the back control to sign-in for a failure that offers one', () => {
    renderSection('confirm_email_change', { kind: 'failed', reason: 'expired_link' });

    expect(screen.getByRole('link', { name: i18n.t('password_recovery.back') })).toHaveAttribute(
      'href',
      '/sign-in'
    );
    expect(
      screen.getByRole('link', { name: i18n.t('email_token.actions.settings') })
    ).toHaveAttribute('href', '/settings');
  });

  it('retries a transient failure from its button', async () => {
    const retry = jest.fn();
    renderSection('confirm_email', { kind: 'failed', reason: 'transient' }, retry);

    await userEvent.click(
      screen.getByRole('button', { name: i18n.t('email_token.actions.retry') })
    );

    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('has no axe violations on a settled failure', async () => {
    const { container } = renderSection('confirm_email_change', {
      kind: 'failed',
      reason: 'email_taken',
    });
    await screen.findByText(i18n.t('email_token.confirm_email_change.email_taken.body'));

    await expectNoA11yViolations(container);
  });
});
