import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';

import {
  SETTINGS_DESKTOP,
  SETTINGS_OUTLINED_PILL,
  SETTINGS_PILL_FROM_TABLET,
  SETTINGS_TABLET,
} from '../profile-form/styles';

import {
  SOCIAL_DIMMED,
  SOCIAL_DISABLED,
  SOCIAL_FORCED_COLORS,
  SOCIAL_GRAYED_OUT,
} from './style-states';

const DIMMED_BUTTON = {
  ...SOCIAL_DIMMED,
  '&:hover': { backgroundColor: paletteColors.background.default },
};

const FORCED_GRAYED_OUT = { [SOCIAL_DISABLED]: SOCIAL_GRAYED_OUT };

export default {
  card: {
    marginInline: '-0.4375rem',
    padding: '0.9375rem 1rem 0.9375rem 1.0625rem',
    backgroundColor: paletteColors.background.default,
    border: `1px solid ${paletteColors.background.subtle}`,
    borderRadius: '0.75rem',
    [SETTINGS_TABLET]: {
      marginInline: 0,
      padding: '1.1875rem 1.9375rem',
    },
    [SETTINGS_DESKTOP]: {
      padding: '1.4375rem 1.9375rem 2.625rem 1.875rem',
    },
  },
  heading: {
    margin: '0 0 1rem',
    fontFamily: 'Golos',
    fontWeight: 600,
    fontSize: '1.125rem',
    lineHeight: '1.375rem',
    color: customColors.text.dark,
    '&:focus:not(:focus-visible)': { outline: 'none' },
    [SETTINGS_TABLET]: {
      marginBottom: '1.25rem',
      fontWeight: 700,
      fontSize: '1.375rem',
      lineHeight: '1.625rem',
    },
    [SETTINGS_DESKTOP]: { marginLeft: '0.0625rem' },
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
    [SETTINGS_TABLET]: {
      gridAutoFlow: 'row',
      columnGap: '0.75rem',
      rowGap: '0.8125rem',
    },
    [SETTINGS_DESKTOP]: { columnGap: '0.25rem', rowGap: '0.5rem' },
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
    color: customColors.text.dark,
  },
  confirmation: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
    marginTop: '1rem',
    fontFamily: 'Golos',
    overflowWrap: 'anywhere',
    [SETTINGS_TABLET]: {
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
    [SETTINGS_TABLET]: { flexDirection: 'row' },
  },
  confirmationButton: {
    '&&': {
      minHeight: '2.75rem',
      [SOCIAL_DISABLED]: DIMMED_BUTTON,
      [SOCIAL_FORCED_COLORS]: FORCED_GRAYED_OUT,
    },
  },
  retryButton: {
    '&&': {
      ...SETTINGS_OUTLINED_PILL,
      width: '100%',
      height: '3.125rem',
      [SOCIAL_DISABLED]: DIMMED_BUTTON,
      [SOCIAL_FORCED_COLORS]: FORCED_GRAYED_OUT,
      [SETTINGS_TABLET]: { ...SETTINGS_PILL_FROM_TABLET, width: 'auto', minWidth: '11.25rem' },
    },
  },
};
