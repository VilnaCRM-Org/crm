import loadIsolated from '@tests/unit/utils/isolated-module';

type SocialStyles =
  (typeof import('@/modules/user/features/settings/components/social-networks/styles'))['default'];

const TABLET = '@media (min-width:768px)';
const DESKTOP = '@media (min-width:1025px)';

const FORCED_COLORS = '@media (forced-colors: active)';
const DISABLED = '&[aria-disabled="true"]';
const FOCUS_RING = { outline: '2px solid #1A1C1E', outlineOffset: '2px' };

const loadStyles = (): Promise<SocialStyles> =>
  loadIsolated(
    async () =>
      (await import('@/modules/user/features/settings/components/social-networks/styles')).default
  );

describe('social networks styles', () => {
  it('pins the card, heading, grid, failure and confirmation tokens', async () => {
    const styles = await loadStyles();

    expect(styles).toEqual({
      card: {
        marginInline: '-0.4375rem',
        padding: '0.9375rem 1rem 0.9375rem 1.0625rem',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E1E7EA',
        borderRadius: '0.75rem',
        [TABLET]: { marginInline: 0, padding: '1.1875rem 1.9375rem' },
        [DESKTOP]: { padding: '1.4375rem 1.9375rem 2.625rem 1.875rem' },
      },
      heading: {
        margin: '0 0 1rem',
        fontFamily: 'Golos',
        fontWeight: 600,
        fontSize: '1.125rem',
        lineHeight: '1.375rem',
        color: '#1A1C1E',
        '&:focus:not(:focus-visible)': { outline: 'none' },
        [TABLET]: {
          marginBottom: '1.25rem',
          fontWeight: 700,
          fontSize: '1.375rem',
          lineHeight: '1.625rem',
        },
        [DESKTOP]: { marginLeft: '0.0625rem' },
      },
      list: {
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        gridTemplateRows: 'repeat(2, auto)',
        gridAutoFlow: 'column',
        columnGap: '0.5625rem',
        rowGap: '0.5rem',
        margin: 0,
        padding: 0,
        listStyle: 'none',
        [TABLET]: { gridAutoFlow: 'row', columnGap: '0.75rem', rowGap: '0.8125rem' },
        [DESKTOP]: { columnGap: '0.25rem', rowGap: '0.5rem' },
      },
      failure: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '1rem',
        marginTop: '1rem',
        fontFamily: 'Golos',
      },
      failureMessage: {
        margin: 0,
        fontWeight: 600,
        fontSize: '1.125rem',
        lineHeight: 'normal',
        color: '#1A1C1E',
      },
      confirmation: {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        marginTop: '1rem',
        fontFamily: 'Golos',
        overflowWrap: 'anywhere',
        [TABLET]: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
        },
      },
      confirmationActions: {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        [TABLET]: { flexDirection: 'row' },
      },
      confirmationButton: {
        '&&': {
          minHeight: '2.75rem',
          [DISABLED]: {
            cursor: 'default',
            opacity: 0.6,
            '&:hover': { backgroundColor: '#FFFFFF' },
          },
          [FORCED_COLORS]: {
            [DISABLED]: { borderColor: 'GrayText', color: 'GrayText', opacity: 1 },
          },
        },
      },
      retryButton: {
        '&&': {
          minWidth: 0,
          maxHeight: 'none',
          margin: 0,
          padding: '0 1.5rem',
          borderRadius: '3.5625rem',
          fontFamily: 'Golos',
          fontWeight: 500,
          fontSize: '0.9375rem',
          lineHeight: '1.125rem',
          letterSpacing: 0,
          textTransform: 'none',
          '&:focus-visible': FOCUS_RING,
          border: '1px solid #969B9D',
          backgroundColor: '#FFFFFF',
          color: '#1A1C1E',
          '&:hover': { backgroundColor: '#F4F5F6' },
          width: '100%',
          height: '3.125rem',
          [DISABLED]: {
            cursor: 'default',
            opacity: 0.6,
            '&:hover': { backgroundColor: '#FFFFFF' },
          },
          [FORCED_COLORS]: {
            [DISABLED]: { borderColor: 'GrayText', color: 'GrayText', opacity: 1 },
          },
          [TABLET]: {
            fontWeight: 600,
            fontSize: '1.125rem',
            lineHeight: 'normal',
            width: 'auto',
            minWidth: '11.25rem',
          },
        },
      },
    });
  });
});
