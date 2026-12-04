import Box from '@mui/material/Box';
import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import AvatarImage from './index';

const SAMPLE_PHOTO =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22%3E' +
  '%3Crect width=%2264%22 height=%2264%22 fill=%22%231EAEFF%22/%3E%3C/svg%3E';

const meta: Meta<typeof AvatarImage> = {
  title: 'Settings/AvatarImage',
  component: AvatarImage,
  tags: ['autodocs'],
  args: { src: SAMPLE_PHOTO, fallback: 'ОП' },
  decorators: [
    (Story): JSX.Element => (
      <Box sx={{ width: '4rem', height: '4rem', display: 'grid', placeItems: 'center' }}>
        <Story />
      </Box>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'A round, cover-fitted profile photo with an empty alt: it always sits inside an ' +
          'aria-hidden avatar whose surrounding control or text already names the person. A null ' +
          'source, or a photo that fails to load, renders the fallback (the monogram) instead; a ' +
          'new source is tried again.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof AvatarImage>;

export const Photo: Story = {};

export const NoPhoto: Story = { args: { src: null } };

export const BrokenPhoto: Story = { args: { src: 'data:image/webp;base64,AAAA' } };
