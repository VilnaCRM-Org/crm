import type { Decorator, Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';
import { MemoryRouter } from 'react-router';

import SocialLinkReturn from '.';

const withReturnRoute: Decorator = function ReturnRouteDecorator(Story): JSX.Element {
  return (
    <MemoryRouter initialEntries={['/auth/social-link']}>
      <Story />
    </MemoryRouter>
  );
};

const meta = {
  title: 'Auth/Pages/SocialLinkReturn',
  component: SocialLinkReturn,
  tags: ['autodocs'],
  decorators: [withReturnRoute],
  parameters: {
    docs: {
      description: {
        component:
          'The /auth/social-link page user-service sends the linking popup to after the ' +
          'provider. It hands ?social_link and ?provider to the settings tab, strips them from ' +
          'the address and closes the popup; if the browser keeps it open, it says where the ' +
          'result is.',
      },
      story: { inline: false },
    },
    layout: 'fullscreen',
  },
} satisfies Meta<typeof SocialLinkReturn>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
