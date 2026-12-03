import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { withMemoryRouter } from '@stories/router-decorators';

import ConfirmEmail from '.';

const meta = {
  title: 'Auth/Pages/ConfirmEmail',
  component: ConfirmEmail,
  tags: ['autodocs'],
  decorators: [withMemoryRouter('/confirm-email')],
  parameters: {
    docs: {
      description: {
        component:
          'The /confirm-email page the e-mail link opens. It calls confirmUser ' +
          'once with the ?token= it strips from the address; Storybook carries no token, ' +
          'so it shows the invalid-link state.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
} satisfies Meta<typeof ConfirmEmail>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
