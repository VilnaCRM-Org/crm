import { LinkedTile } from '../src/modules/user/features/settings/components/social-networks/social-tile';
import BadgeLinkedTile from '../src/modules/user/features/settings/components/social-networks/social-tile-badge';
import LabelledLinkedTile from '../src/modules/user/features/settings/components/social-networks/social-tile-labelled';
import type { LinkedTileRenderer } from '../src/modules/user/features/settings/types/components/social-networks';
import type { SocialTileStyle } from '../src/modules/user/features/settings/types/components/social-tile-style';

export const SOCIAL_TILE_STYLES: readonly SocialTileStyle[] = ['tinted', 'badge', 'labelled'];

export const LINKED_TILE_RENDERERS: Readonly<Record<SocialTileStyle, LinkedTileRenderer>> = {
  tinted: LinkedTile,
  badge: BadgeLinkedTile,
  labelled: LabelledLinkedTile,
};
