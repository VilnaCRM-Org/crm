import Box from '@mui/material/Box';
import type { Meta, StoryObj } from '@storybook/react-webpack5';
import type { JSX } from 'react';
import type { Viewport, ViewportMap, ViewportType } from 'storybook/viewport';

import { LINKED_TILE_RENDERERS } from '@stories/social-tile-styles';
import { noop, noopAsync } from '@stories/story-callbacks';
import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';
import UIShellContent from '@vilnacrm/platform-module/ui/ui-shell-content';

import type { SocialTileStyle } from '../../types/components/social-tile-style';
import type { SocialLinks } from '../../types/social-link/social-links';
import SettingsGrid from '../settings-grid';

import { SocialNetworksCard } from './index';

interface ComparisonRow {
  readonly tileStyle: SocialTileStyle;
  readonly caption: string;
}

const LINKED: SocialLinks = {
  status: 'ready',
  linked: { items: ['google', 'github'] },
  busy: false,
  link: noopAsync,
  unlink: noopAsync,
  retry: noop,
};

const BUSY: SocialLinks = { ...LINKED, busy: true };

const ROWS: readonly ComparisonRow[] = [
  {
    tileStyle: 'tinted',
    caption: '1 — Tinted: the shipped tile and the default (Figma 315:11754)',
  },
  {
    tileStyle: 'badge',
    caption: '2 — Badge: status badge and danger-lane bin (UI kit 451:25845, 632:46703)',
  },
  {
    tileStyle: 'labelled',
    caption: '3 — Labelled: selected outline and outlined pill (UI kit 439:19640, 439:19257)',
  },
];

const comparisonViewport = (width: number, height: number, type: ViewportType): Viewport => ({
  name: `Comparison ${type} (${width})`,
  styles: { width: `${width}px`, height: `${height}px` },
  type,
});

const VIEWPORTS: ViewportMap = {
  comparison375: comparisonViewport(375, 812, 'mobile'),
  comparison768: comparisonViewport(768, 1024, 'tablet'),
  comparison1025: comparisonViewport(1025, 768, 'desktop'),
  comparison1100: comparisonViewport(1100, 800, 'desktop'),
  comparison1440: comparisonViewport(1440, 900, 'desktop'),
};

const FROM_SIDEBAR = '@media (min-width:768px)';

const TABLET_ONLY = `${FROM_SIDEBAR} and (max-width:1439.95px)`;

const STAGE = {
  frame: {
    flexGrow: 1,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateRows: '64px 1fr auto',
    [FROM_SIDEBAR]: { gridTemplateColumns: 'auto minmax(0, 1fr)' },
  },
  navStandIn: {
    gridColumn: 1,
    gridRow: 2,
    display: 'none',
    width: '250px',
    height: '801px',
    maxHeight: 'calc(100vh - 76px)',
    [FROM_SIDEBAR]: { display: 'block' },
    [TABLET_ONLY]: { width: '251px', height: '1152px' },
  },
  main: {
    gridColumn: 1,
    gridRow: 2,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    [FROM_SIDEBAR]: { gridColumn: 2 },
  },
  standIn: {
    boxSizing: 'border-box',
    border: `1px dashed ${paletteColors.background.subtle}`,
    borderRadius: '0.75rem',
  },
  secondColumn: { minHeight: '20rem' },
  column: { display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: 0 },
  heading: {
    margin: '1.5rem 0 0',
    fontFamily: 'Golos',
    fontWeight: 700,
    fontSize: '1.375rem',
    color: customColors.text.dark,
  },
  caption: {
    margin: '0.75rem 0 0',
    fontFamily: 'Golos',
    fontWeight: 600,
    fontSize: '0.9375rem',
    color: customColors.text.primary,
  },
} as const;

function StyleCards({ tileStyle, caption }: ComparisonRow): JSX.Element {
  return (
    <Box sx={STAGE.column}>
      <Box component="p" sx={STAGE.caption}>
        {caption}
      </Box>
      <SocialNetworksCard links={LINKED} linkedTile={LINKED_TILE_RENDERERS[tileStyle]} />
      <Box component="p" sx={STAGE.caption}>
        Busy
      </Box>
      <SocialNetworksCard links={BUSY} linkedTile={LINKED_TILE_RENDERERS[tileStyle]} />
    </Box>
  );
}

function ComparisonStage(): JSX.Element {
  return (
    <Box sx={STAGE.frame}>
      <Box aria-hidden="true" sx={[STAGE.navStandIn, STAGE.standIn]} />
      <Box component="main" sx={STAGE.main}>
        <UIShellContent>
          <Box component="h1" sx={STAGE.heading}>
            Linked social tile styles
          </Box>
          <SettingsGrid>
            <Box sx={STAGE.column}>
              {ROWS.map((row) => (
                <StyleCards key={row.tileStyle} tileStyle={row.tileStyle} caption={row.caption} />
              ))}
            </Box>
            <Box aria-hidden="true" sx={[STAGE.standIn, STAGE.secondColumn]} />
          </SettingsGrid>
        </UIShellContent>
      </Box>
    </Box>
  );
}

const meta: Meta<typeof ComparisonStage> = {
  title: 'Settings/SocialNetworks/Comparison',
  component: ComparisonStage,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: { options: VIEWPORTS },
    docs: {
      description: {
        component:
          'The three trial styles of a linked social tile, stacked in the profile column of ' +
          'the settings page at the widths the product owner compares them at: 375, 768, ' +
          '1025, 1100 and 1440 px. Google and GitHub are linked in every card, and each style ' +
          'is shown idle and busy. The dashed boxes stand in for the sidebar and the two-factor ' +
          'card, so each card gets the width the page gives it; the tile media queries follow ' +
          'the viewport and the labelled pill follows its own tile, showing "Відключити" from ' +
          'a 16rem tile content box and a 44 px bin circle below that. The settings page ' +
          'always renders `tinted`: the badge and labelled renderers reach the card only ' +
          'through its `linkedTile` prop, set here from `.storybook/social-tile-styles.ts`, so ' +
          'neither ships in the settings chunk. The losing styles are removed in one change ' +
          'once one is picked.',
      },
      story: { inline: false },
    },
  },
};

export default meta;

type Story = StoryObj<typeof ComparisonStage>;

export const Phone375: Story = {
  globals: { viewport: { value: 'comparison375', isRotated: false } },
};

export const Tablet768: Story = {
  globals: { viewport: { value: 'comparison768', isRotated: false } },
};

export const Desktop1025: Story = {
  globals: { viewport: { value: 'comparison1025', isRotated: false } },
};

export const Desktop1100: Story = {
  globals: { viewport: { value: 'comparison1100', isRotated: false } },
};

export const Desktop1440: Story = {
  globals: { viewport: { value: 'comparison1440', isRotated: false } },
};
