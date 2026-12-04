import type { Meta, StoryObj } from '@storybook/react-webpack5';

import SocialLinkReturnView from '@auth/components/social-link-return-view';
import { inRecoveryCard } from '@stories/auth-card-decorators';

const meta: Meta<typeof SocialLinkReturnView> = {
  title: 'Auth/Components/SocialLinkReturnView',
  component: SocialLinkReturnView,
  tags: ['autodocs'],
  decorators: [inRecoveryCard],
  parameters: {
    docs: {
      description: {
        component:
          'What the linking popup shows on /auth/social-link after the provider, if the browser ' +
          'does not close it: a focused heading and where to find the result. user-service ' +
          'completes the link; the popup only hands its result to the settings tab.',
      },
    },
  },
};

export default meta;

export const Default: StoryObj<typeof SocialLinkReturnView> = {};
