import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import { withMemoryRouter } from '@stories/router-decorators';

import ConfirmEmail from './confirm-email';
import EmailChangeCancel from './email-change-cancel';
import EmailChangeConfirm from './email-change-confirm';

const meta = {
  title: 'Auth/Pages/EmailTokenPages',
  component: ConfirmEmail,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'The three pages an e-mail link opens: /confirm-email (confirmUser), ' +
          '/email-change/confirm (confirmEmailChangeUser) and /email-change/cancel ' +
          '(cancelEmailChangeUser). Each calls its mutation once with the ?token= it strips ' +
          'from the address; Storybook carries no token, so each shows the invalid-link state.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ConfirmEmail>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ConfirmEmailPage: Story = { decorators: [withMemoryRouter('/confirm-email')] };

export const EmailChangeConfirmPage: Story = {
  decorators: [withMemoryRouter('/email-change/confirm')],
  render: (): JSX.Element => <EmailChangeConfirm />,
};

export const EmailChangeCancelPage: Story = {
  decorators: [withMemoryRouter('/email-change/cancel')],
  render: (): JSX.Element => <EmailChangeCancel />,
};
