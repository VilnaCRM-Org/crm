import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';

import { SETTINGS_DESKTOP, SETTINGS_FOCUS_RING, SETTINGS_TABLET } from '../profile-form/styles';

import {
  SOCIAL_DIMMED,
  SOCIAL_DISABLED,
  SOCIAL_FORCED_COLORS,
  SOCIAL_GRAYED_OUT,
} from './style-states';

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

const ENABLED_HOVER = '&:hover:not([aria-disabled="true"])';

export default {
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
    backgroundColor: paletteColors.background.default,
    border: `1px solid ${paletteColors.background.subtle}`,
    borderRadius: '0.75rem',
    [SETTINGS_DESKTOP]: { borderWidth: '2px' },
  },
  link: {
    padding: 0,
    cursor: 'pointer',
    [ENABLED_HOVER]: { backgroundColor: customColors.surface.page },
    '&:focus-visible': SETTINGS_FOCUS_RING,
    [SOCIAL_DISABLED]: SOCIAL_DIMMED,
    [SOCIAL_FORCED_COLORS]: {
      borderColor: 'ButtonText',
      [SOCIAL_DISABLED]: SOCIAL_GRAYED_OUT,
    },
  },
  linked: {
    justifyContent: 'space-between',
    paddingInline: '1.4375rem 0.9375rem',
    backgroundColor: customColors.surface.brandTint,
    borderColor: customColors.brand.blue,
    [SETTINGS_TABLET]: { justifyContent: 'center', paddingInline: 0 },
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
    color: customColors.brand.blue,
    [ENABLED_HOVER]: { color: paletteColors.primary.hover },
    '&:focus-visible': SETTINGS_FOCUS_RING,
    [SOCIAL_DISABLED]: SOCIAL_DIMMED,
    [SOCIAL_FORCED_COLORS]: {
      color: 'ButtonText',
      [SOCIAL_DISABLED]: { color: 'GrayText', opacity: 1 },
    },
  },
  icon: {
    width: '1.375rem',
    height: '1.375rem',
    [SOCIAL_FORCED_COLORS]: { '& [fill="black"]': { fill: 'currentColor' } },
  },
  unlinkIcon: { width: '1.5rem', height: '1.5rem', fill: 'none' },
  label: {
    ...VISUALLY_HIDDEN,
    fontFamily: 'Golos',
    fontWeight: 600,
    fontSize: '1.125rem',
    lineHeight: 'normal',
    color: customColors.text.dark,
    [SETTINGS_TABLET]: {
      position: 'static',
      width: 'auto',
      height: 'auto',
      margin: 0,
      overflow: 'visible',
      clip: 'auto',
    },
  },
  status: VISUALLY_HIDDEN,
};
