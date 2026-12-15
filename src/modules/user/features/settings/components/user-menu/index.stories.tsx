import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { withMemoryRouter } from '@stories/router-decorators';
import { noop } from '@stories/story-callbacks';
import { withUserMenuPadding } from '@stories/user-menu-story-frame';

import UserMenu from '.';

const meta: Meta<typeof UserMenu> = {
  title: 'Settings/UserMenu/UserMenu',
  component: UserMenu,
  tags: ['autodocs'],
  args: {
    layout: 'desktop',
    identity: { displayName: 'Євгенія Маслова', monogram: 'ЄМ' },
    signOut: noop,
  },
  argTypes: {
    layout: { control: { type: 'inline-radio' }, options: ['mobile', 'tablet', 'desktop'] },
  },
  decorators: [withMemoryRouter('/'), withUserMenuPadding],
  parameters: {
    docs: {
      description: {
        component:
          'The user chip and its menu. The layout comes from the `layout` prop the shell slot ' +
          'passes, which the shell derives from the viewport: the chip on tablet and desktop, ' +
          'the avatar on mobile. Pending (no name yet) shows the person glyph and is still ' +
          'operable. Escape returns focus to the chip, Tab closes the menu and moves on, and a ' +
          'click outside closes it without activating what lies under the pointer and returns ' +
          'focus to the chip.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof UserMenu>;

export const Ready: Story = {};

export const Pending: Story = { args: { identity: null } };

export const ReadyMobile: Story = {
  args: { layout: 'mobile' },
  globals: { viewport: { value: 'xs', isRotated: false } },
};

export const ReadyDesktop: Story = {
  args: { layout: 'desktop' },
  globals: { viewport: { value: 'xl', isRotated: false } },
};
