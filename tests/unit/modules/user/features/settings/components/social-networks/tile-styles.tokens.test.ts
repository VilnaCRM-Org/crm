import loadIsolated from '@tests/unit/utils/isolated-module';

type TileStylesModule =
  typeof import('@/modules/user/features/settings/components/social-networks/tile-styles');

type TileStyles = TileStylesModule['default'];

const TABLET = '@media (min-width:768px)';
const DESKTOP = '@media (min-width:1025px)';

const FORCED_COLORS = '@media (forced-colors: active)';
const DISABLED = '&[aria-disabled="true"]';
const ENABLED_HOVER = '&:hover:not([aria-disabled="true"])';
const FOCUS_RING = { outline: '2px solid #1A1C1E', outlineOffset: '2px' };

const loadStyles = (): Promise<TileStyles> =>
  loadIsolated(
    async () =>
      (await import('@/modules/user/features/settings/components/social-networks/tile-styles'))
        .default
  );

const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

describe('social network tile styles', () => {
  it('pins the tile, link, unlink, icon and label tokens of the Figma frames', async () => {
    const styles = await loadStyles();

    expect(styles).toEqual({
      item: { minWidth: 0 },
      tile: {
        position: 'relative',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5625rem',
        boxSizing: 'border-box',
        minHeight: '3.625rem',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E1E7EA',
        borderRadius: '0.75rem',
        [DESKTOP]: { borderWidth: '2px' },
      },
      link: {
        padding: 0,
        cursor: 'pointer',
        [ENABLED_HOVER]: { backgroundColor: '#FBFBFB' },
        '&:focus-visible': FOCUS_RING,
        [DISABLED]: { cursor: 'default', opacity: 0.6 },
        [FORCED_COLORS]: {
          borderColor: 'ButtonText',
          [DISABLED]: { borderColor: 'GrayText', color: 'GrayText', opacity: 1 },
        },
      },
      linked: {
        justifyContent: 'space-between',
        paddingInline: '1.4375rem 0.9375rem',
        backgroundColor: '#E8F7FF',
        borderColor: '#1EAEFF',
        [TABLET]: { justifyContent: 'center', paddingInline: 0 },
      },
      unlink: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '2.75rem',
        height: '2.75rem',
        marginInline: '-0.625rem',
        padding: 0,
        border: 0,
        borderRadius: '0.5rem',
        background: 'none',
        cursor: 'pointer',
        color: '#1EAEFF',
        [ENABLED_HOVER]: { color: '#00A3FF' },
        '&:focus-visible': FOCUS_RING,
        [DISABLED]: { cursor: 'default', opacity: 0.6 },
        [FORCED_COLORS]: {
          color: 'ButtonText',
          [DISABLED]: { color: 'GrayText', opacity: 1 },
        },
      },
      unlinkIcon: { width: '1.5rem', height: '1.5rem', fill: 'none' },
      icon: {
        width: '1.375rem',
        height: '1.375rem',
        [FORCED_COLORS]: { '& [fill="black"]': { fill: 'currentColor' } },
      },
      label: {
        ...VISUALLY_HIDDEN,
        fontFamily: 'Golos',
        fontWeight: 600,
        fontSize: '1.125rem',
        lineHeight: 'normal',
        color: '#1A1C1E',
        [TABLET]: {
          position: 'static',
          width: 'auto',
          height: 'auto',
          margin: 0,
          overflow: 'visible',
          clip: 'auto',
        },
      },
      status: VISUALLY_HIDDEN,
    });
  });
});
