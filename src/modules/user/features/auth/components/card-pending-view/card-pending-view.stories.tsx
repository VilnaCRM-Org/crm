import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import CardPendingView from '@auth/components/card-pending-view';
import SocialSignInPendingView from '@auth/components/social-sign-in-pending-view';
import { inRecoveryCard } from '@stories/auth-card-decorators';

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
          'a visible, unfocused h1 and the deferred spinner that announces it politely. The ' +
          'social sign-in callback shows it through SocialSignInPendingView, which names the ' +
          'provider in the message.',
      },
    },
  },
};

export default meta;

type Story = StoryObj<typeof CardPendingView>;

export const ConfirmingEmail: Story = {};

export const CancellingEmailChange: Story = { args: { message: 'Скасовуємо зміну пошти…' } };

export const SocialSignInWithGoogle: Story = {
  render: (): JSX.Element => <SocialSignInPendingView providerLabel="Google" />,
};

export const SocialSignInWithGitHub: Story = {
  render: (): JSX.Element => <SocialSignInPendingView providerLabel="GitHub" />,
};
