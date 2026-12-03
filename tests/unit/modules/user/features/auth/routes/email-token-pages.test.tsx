import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import type { ComponentType, JSX } from 'react';

import ConfirmEmail from '@auth/routes/confirm-email';
import EmailChangeCancel from '@auth/routes/email-change-cancel';
import EmailChangeConfirm from '@auth/routes/email-change-confirm';
import type { EmailTokenPageProps } from '@auth/types/email-token/view';

jest.mock('@auth/components/email-token', () => ({
  __esModule: true,
  default: ({ action }: EmailTokenPageProps): JSX.Element => <p>{`page ${action}`}</p>,
}));

describe('e-mail token route pages', () => {
  it.each<[string, ComponentType, string]>([
    ['ConfirmEmail', ConfirmEmail, 'confirm_email'],
    ['EmailChangeConfirm', EmailChangeConfirm, 'confirm_email_change'],
    ['EmailChangeCancel', EmailChangeCancel, 'cancel_email_change'],
  ])('%s renders the e-mail token page for its action', (_, Page, action) => {
    render(<Page />);

    expect(screen.getByText(`page ${action}`)).toBeInTheDocument();
  });
});
