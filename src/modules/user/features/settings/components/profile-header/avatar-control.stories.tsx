import Box from '@mui/material/Box';
import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import AvatarControl from './avatar-control';

const ignore = (): void => undefined;

const meta: Meta<typeof AvatarControl> = {
  title: 'Settings/ProfileHeader/AvatarControl',
  component: AvatarControl,
  tags: ['autodocs'],
  args: {
    hasAvatar: false,
    busy: null,
    accept: 'image/jpeg,image/png,image/webp',
    onUpload: ignore,
    onRemove: ignore,
    buttonRef: { current: null },
  },
  argTypes: { busy: { control: 'select', options: [null, 'upload', 'remove'] } },
  decorators: [
    (Story): JSX.Element => (
      <Box sx={{ position: 'relative', width: '6.1875rem', height: '6.1875rem' }}>
        <Story />
      </Box>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'The pencil badge on the profile avatar as a real button named "Змінити фото профілю". ' +
          'It opens a menu with "Завантажити фото" (opens the hidden, labelled file input, which ' +
          'accepts JPEG, PNG and WebP) and, only when a photo exists, "Видалити фото". While a ' +
          'request runs the pencil turns into a spinner, the button is aria-disabled and a ' +
          'polite ' +
          'status announces the work; the outcome is announced by the page notification outlet.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof AvatarControl>;

export const NoPhoto: Story = {};

export const WithPhoto: Story = { args: { hasAvatar: true } };

export const Uploading: Story = { args: { busy: 'upload' } };

export const Removing: Story = { args: { hasAvatar: true, busy: 'remove' } };
