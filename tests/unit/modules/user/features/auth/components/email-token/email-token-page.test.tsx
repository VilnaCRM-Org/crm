import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { JSX } from 'react';

import appI18n from '@/i18n';
import EmailTokenPage from '@auth/components/email-token';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenSectionProps } from '@auth/types/email-token/view';

jest.mock(
  '@auth/components/recovery-page-layout',
  () => jest.requireActual('@tests/unit/utils/recovery-route-harness').recoveryPageLayoutModule
);

jest.mock('@auth/components/email-token/email-token-section', () => ({
  __esModule: true,
  default: ({ action }: EmailTokenSectionProps): JSX.Element => <p>{`section ${action}`}</p>,
}));

describe('EmailTokenPage', () => {
  it.each<[EmailTokenAction, string]>([
    ['confirm_email', 'email_token.page_title.confirm_email'],
    ['confirm_email_change', 'email_token.page_title.confirm_email_change'],
    ['cancel_email_change', 'email_token.page_title.cancel_email_change'],
  ])('renders the %s section inside the recovery layout titled %s', async (action, titleKey) => {
    render(<EmailTokenPage action={action} />);

    const section = await screen.findByText(`section ${action}`);

    expect(screen.getByRole('main', { name: titleKey })).toContainElement(section);
  });

  it('registers the e-mail token catalog on the app i18n instance when its module loads', () => {
    expect(appI18n.getResource('uk', 'translation', 'email_token.actions.retry')).toBe(
      'Спробувати ще раз'
    );
    expect(appI18n.getResource('en', 'translation', 'email_token.actions.retry')).toBe('Try again');
  });
});
