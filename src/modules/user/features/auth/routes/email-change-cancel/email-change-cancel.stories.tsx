import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { withMemoryRouter } from '@stories/router-decorators';

import EmailChangeCancel from '.';

const meta = {
  title: 'Auth/Pages/EmailChangeCancel',
  component: EmailChangeCancel,
  tags: ['autodocs'],
  decorators: [withMemoryRouter('/email-change/cancel')],
  parameters: {
    docs: {
      description: {
        component:
          'The /email-change/cancel page the e-mail link opens. It calls cancelEmailChangeUser ' +
          'once with the ?token= it strips from the address; Storybook carries no token, ' +
          'so it shows the invalid-link state.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
} satisfies Meta<typeof EmailChangeCancel>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
