import type { Decorator, Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import AuthCard from '@auth/components/auth-card';
import EmailTokenSection from '@auth/components/email-token/email-token-section';
import { withMemoryRouter } from '@stories/router-decorators';

const inRecoveryCard: Decorator = function RecoveryCardDecorator(Story): JSX.Element {
  return (
    <AuthCard variant="recovery">
      <Story />
    </AuthCard>
  );
};

const meta: Meta<typeof EmailTokenSection> = {
  title: 'Auth/EmailToken/EmailTokenSection',
  component: EmailTokenSection,
  tags: ['autodocs'],
  decorators: [inRecoveryCard, withMemoryRouter('/confirm-email')],
  args: { action: 'confirm_email' },
  parameters: {
    docs: {
      description: {
        component:
          'The card body of the e-mail link pages. It reads ?token=, strips it, calls the ' +
          'action mutation once and shows the result with its next step. Storybook carries no ' +
          'token, so each story shows the invalid-link state of its action.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof EmailTokenSection>;

export const ConfirmEmail: Story = {};
export const ConfirmEmailChange: Story = { args: { action: 'confirm_email_change' } };
export const CancelEmailChange: Story = { args: { action: 'cancel_email_change' } };
