import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';

import { LINKED_TILE_RENDERERS, SOCIAL_TILE_STYLES } from '@stories/social-tile-styles';
import { noop, noopAsync } from '@stories/story-callbacks';

import type { SocialNetworksCardProps } from '../../types/components/social-networks';
import type { SocialTileStyle } from '../../types/components/social-tile-style';
import type { SocialLinks } from '../../types/social-link/social-links';

import { SocialNetworksCard } from './index';

const UNLINKED: SocialLinks = {
  status: 'ready',
  linked: { items: [] },
  busy: false,
  link: noopAsync,
  unlink: noopAsync,
  retry: noop,
};

interface SocialNetworksStoryArgs extends Omit<SocialNetworksCardProps, 'linkedTile'> {
  readonly tileStyle: SocialTileStyle;
}

function StyledSocialNetworksCard({ tileStyle, links }: SocialNetworksStoryArgs): JSX.Element {
  return <SocialNetworksCard links={links} linkedTile={LINKED_TILE_RENDERERS[tileStyle]} />;
}

const meta: Meta<typeof StyledSocialNetworksCard> = {
  title: 'Settings/SocialNetworks',
  component: StyledSocialNetworksCard,
  tags: ['autodocs'],
  args: { links: UNLINKED, tileStyle: 'tinted' },
  argTypes: {
    links: { control: false },
    tileStyle: { control: 'select', options: SOCIAL_TILE_STYLES },
  },
  parameters: {
    docs: {
      description: {
        component:
          'The social networks card under the profile card. A tile that is not linked is a ' +
          'button that opens the provider in a popup; a linked tile is light blue with an ' +
          'unlink button. Until the linked providers are known, and after they could not be ' +
          'loaded, the tiles are a plain list. Below 768 px the tiles show the icon only and ' +
          'fill the columns first, like the sign-in provider grid. Figma 315:11754. The ' +
          '`tileStyle` control switches the linked tiles between the three trial styles that ' +
          'Settings/SocialNetworks/Comparison sets side by side, handing the card its ' +
          '`linkedTile` renderer; the settings page passes none, so it always renders `tinted` ' +
          'and its chunk holds neither trial renderer.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof StyledSocialNetworksCard>;

export const NotConnected: Story = {};

export const Connected: Story = {
  args: {
    links: { ...UNLINKED, linked: { items: ['google', 'facebook', 'github', 'twitter'] } },
  },
};

export const Busy: Story = {
  args: { links: { ...UNLINKED, busy: true, linked: { items: ['google'] } } },
};

export const Loading: Story = { args: { links: { ...UNLINKED, status: 'loading' } } };

export const LoadFailed: Story = { args: { links: { ...UNLINKED, status: 'failed' } } };

export const Retrying: Story = { args: { links: { ...UNLINKED, status: 'retrying' } } };
