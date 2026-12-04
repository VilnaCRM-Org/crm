import '@testing-library/jest-dom';
import { ThemeProvider } from '@mui/material/styles';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import AuthCard from '@auth/components/auth-card';
import EmailTokenSection from '@auth/components/email-token/email-token-section';
import useEmailTokenRun from '@auth/hooks/use-email-token-run';
import useAuthStore from '@auth/stores/use-auth-store';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenOutcome } from '@auth/types/email-token/outcome';
import { buildToken } from '@tests/builders';
import createEmailTokenLocaleI18n from '@tests/unit/utils/create-email-token-locale-i18n';
import { testTheme } from '@tests/unit/utils/render-with-providers';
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

type Locale = 'uk' | 'en';

const mockUseRun = useEmailTokenRun as jest.Mock;
const LOCALES: readonly Locale[] = ['uk', 'en'];

const SETTLED: ReadonlyArray<readonly [EmailTokenAction, EmailTokenOutcome]> = [
  ['confirm_email', { kind: 'redeemed' }],
  ['confirm_email', { kind: 'failed', reason: 'invalid_link' }],
  ['confirm_email', { kind: 'failed', reason: 'rate_limited' }],
  ['confirm_email', { kind: 'failed', reason: 'transient' }],
  ['confirm_email_change', { kind: 'redeemed' }],
  ['confirm_email_change', { kind: 'failed', reason: 'invalid_link' }],
  ['confirm_email_change', { kind: 'failed', reason: 'expired_link' }],
  ['confirm_email_change', { kind: 'failed', reason: 'email_taken' }],
  ['confirm_email_change', { kind: 'failed', reason: 'rate_limited' }],
  ['confirm_email_change', { kind: 'failed', reason: 'transient' }],
  ['cancel_email_change', { kind: 'redeemed' }],
  ['cancel_email_change', { kind: 'failed', reason: 'invalid_link' }],
  ['cancel_email_change', { kind: 'failed', reason: 'rate_limited' }],
  ['cancel_email_change', { kind: 'failed', reason: 'transient' }],
];

const CASES = LOCALES.flatMap((locale) =>
  SETTLED.map(([action, outcome]) => [locale, action, outcome] as const)
);

const renderCard = (
  locale: Locale,
  action: EmailTokenAction,
  outcome: EmailTokenOutcome | null
): ReturnType<typeof render> => {
  mockUseRun.mockReturnValue({ outcome, retry: jest.fn() });
  return render(
    <ThemeProvider theme={testTheme}>
      <I18nextProvider i18n={createEmailTokenLocaleI18n(locale)}>
        <MemoryRouter>
          <main>
            <AuthCard variant="recovery">
              <EmailTokenSection action={action} />
            </AuthCard>
          </main>
        </MemoryRouter>
      </I18nextProvider>
    </ThemeProvider>
  );
};

describe('e-mail token pages accessibility', () => {
  beforeEach(() => resetClientStores());
  afterEach(() => {
    jest.clearAllMocks();
    act(() => resetClientStores());
  });

  it.each(CASES)(
    'gives the %s %s %o state one focused h1, a filled polite status and no axe violations',
    async (locale, action, outcome) => {
      const { container } = renderCard(locale, action, outcome);

      const heading = screen.getByRole('heading', { level: 1 });
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(heading).toHaveFocus();
      const status = screen.getByRole('status');
      expect(status).toHaveAttribute('aria-live', 'polite');
      await waitFor(() => expect(status).not.toBeEmptyDOMElement());

      await expectNoA11yViolations(container);
    }
  );

  it.each(LOCALES)('keeps the %s signed-in dead-link state accessible', async (locale) => {
    useAuthStore.setState({ token: buildToken() });
    const { container } = renderCard(locale, 'confirm_email', {
      kind: 'failed',
      reason: 'invalid_link',
    });
    await waitFor(() => expect(screen.getByRole('status')).not.toBeEmptyDOMElement());

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    await expectNoA11yViolations(container);
  });

  it.each(LOCALES)('announces the %s pending state once without moving focus', async (locale) => {
    const { container } = renderCard(locale, 'confirm_email_change', null);

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).not.toHaveFocus();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(heading.textContent ?? '')
    );

    await expectNoA11yViolations(container);
  });
});
