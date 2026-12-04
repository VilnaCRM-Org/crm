import type { Meta, StoryObj } from '@storybook/react-webpack5';

import { ProfileHeaderView } from './index';

const SAMPLE_PHOTO =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E' +
  '%3Crect width=%2264%22 height=%2264%22 fill=%22%231EAEFF%22/%3E' +
  '%3Ccircle cx=%2232%22 cy=%2226%22 r=%2212%22 fill=%22%23E8F7FF%22/%3E' +
  '%3Crect x=%2212%22 y=%2242%22 width=%2240%22 height=%2222%22 rx=%2211%22 ' +
  'fill=%22%23E8F7FF%22/%3E%3C/svg%3E';

const BROKEN_PHOTO = 'data:image/webp;base64,AAAA';

const meta: Meta<typeof ProfileHeaderView> = {
  title: 'Settings/ProfileHeader',
  component: ProfileHeaderView,
  tags: ['autodocs'],
  args: { fullName: 'Олена Петренко', avatarUrl: null },
  argTypes: { fullName: { control: 'text' } },
  parameters: {
    docs: {
      description: {
        component:
          'The greeting at the top of the profile card: a decorative monogram of the first ' +
          'letters of the greeted name on a #E1E7EA disc, or the profile photo when one is set, ' +
          'with the pencil badge (the page replaces it with the avatar menu button, see ' +
          'Settings/ProfileHeader/AvatarControl). ' +
          '"Вітаємо!" in the Figma grey #969B9D (an accepted contrast exception) and the name in ' +
          '#1A1C1E. A full ПІБ is greeted by first name and surname. An empty name shows a ' +
          'person glyph, and a photo that fails to load falls back to the monogram.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof ProfileHeaderView>;

export const WithName: Story = {};

export const SingleWord: Story = { args: { fullName: 'Admin' } };

export const EmptyName: Story = { args: { fullName: '' } };

export const WithPhoto: Story = { args: { avatarUrl: SAMPLE_PHOTO } };

export const BrokenPhotoFallsBack: Story = { args: { avatarUrl: BROKEN_PHOTO } };
