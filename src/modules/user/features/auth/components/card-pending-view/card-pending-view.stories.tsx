import type { Decorator, Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import AuthCard from '@auth/components/auth-card';
import CardPendingView from '@auth/components/card-pending-view';

const inRecoveryCard: Decorator = function RecoveryCardDecorator(Story): JSX.Element {
  return (
    <AuthCard variant="recovery">
      <Story />
    </AuthCard>
  );
};

const meta: Meta<typeof CardPendingView> = {
  title: 'Auth/Components/CardPendingView',
  component: CardPendingView,
  tags: ['autodocs'],
  decorators: [inRecoveryCard],
  args: { message: 'Підтверджуємо вашу пошту…' },
  parameters: {
    docs: {
      description: {
        component:
          'The waiting state of a card page that calls user-service on arrival: the message as ' +
          'a visible, unfocused h1 and the deferred spinner that announces it politely.',
      },
    },
  },
};

export default meta;

export const ConfirmingEmail: StoryObj<typeof CardPendingView> = {};
export const CancellingEmailChange: StoryObj<typeof CardPendingView> = {
  args: { message: 'Скасовуємо зміну пошти…' },
};
