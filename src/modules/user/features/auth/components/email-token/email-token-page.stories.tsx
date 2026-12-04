import type { Meta, StoryObj } from '@storybook/react-webpack5';

import EmailTokenPage from '@auth/components/email-token';
import { withMemoryRouter } from '@stories/router-decorators';

const meta: Meta<typeof EmailTokenPage> = {
  title: 'Auth/EmailToken/EmailTokenPage',
  component: EmailTokenPage,
  tags: ['autodocs'],
  decorators: [withMemoryRouter('/email-change/confirm')],
  args: { action: 'confirm_email_change' },
  parameters: {
    docs: {
      description: {
        component:
          'The auth recovery layout and card around EmailTokenSection, titled for its action. ' +
          'Without a token in the address it shows the invalid-link state.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
};

export default meta;

export const ConfirmEmailChange: StoryObj<typeof EmailTokenPage> = {};
