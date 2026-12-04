import type { Meta, StoryObj } from '@storybook/react-webpack5';

import UserAvatar from './user-avatar';

const SAMPLE_PHOTO =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E' +
  '%3Crect width=%2264%22 height=%2264%22 fill=%22%231EAEFF%22/%3E' +
  '%3Ccircle cx=%2232%22 cy=%2226%22 r=%2212%22 fill=%22%23E8F7FF%22/%3E' +
  '%3Crect x=%2212%22 y=%2242%22 width=%2240%22 height=%2222%22 rx=%2211%22 ' +
  'fill=%22%23E8F7FF%22/%3E%3C/svg%3E';

const BROKEN_PHOTO = 'data:image/webp;base64,AAAA';

const meta: Meta<typeof UserAvatar> = {
  title: 'Settings/UserMenu/UserAvatar',
  component: UserAvatar,
  tags: ['autodocs'],
  args: { monogram: 'ЄМ', size: 'chip' },
  argTypes: { size: { control: 'select', options: ['chip', 'avatar'] } },
  parameters: {
    docs: {
      description: {
        component:
          'The monogram disc: 32 px in the chip and 40 px as the mobile avatar, `#E1E7EA` with ' +
          'the initials in `#1A1C1E`. When `avatarUrl` is set the photo fills the ' +
          'disc; a null URL or a photo that fails to load falls back to the initials, and an ' +
          'empty monogram shows the person glyph. It is decorative: the control it sits in ' +
          'names it.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof UserAvatar>;

export const Chip: Story = {};

export const Avatar: Story = { args: { size: 'avatar' } };

export const EmptyMonogram: Story = { args: { monogram: '' } };

export const WithPhoto: Story = { args: { avatarUrl: SAMPLE_PHOTO } };

export const BrokenPhotoFallsBack: Story = { args: { avatarUrl: BROKEN_PHOTO } };
