import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { withMemoryRouter } from '@stories/router-decorators';

import EmailChangeConfirm from '.';

const meta = {
  title: 'Auth/Pages/EmailChangeConfirm',
  component: EmailChangeConfirm,
  tags: ['autodocs'],
  decorators: [withMemoryRouter('/email-change/confirm')],
  parameters: {
    docs: {
      description: {
        component:
          'The /email-change/confirm page the e-mail link opens. It calls confirmEmailChangeUser ' +
          'once with the ?token= it strips from the address; Storybook carries no token, ' +
          'so it shows the invalid-link state.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
} satisfies Meta<typeof EmailChangeConfirm>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
