import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

export default {
  errorBannerFocus: {
    outline: 'none',
    '&:focus-visible': {
      outline: `2px solid ${paletteColors.error.main}`,
      outlineOffset: '2px',
    },
  },

  errorText: {
    marginBottom: '1rem',
    fontFamily: 'Golos',
    fontWeight: 400,
    fontSize: '1rem',
    lineHeight: '1.625rem',
    letterSpacing: 0,
    color: paletteColors.error.text,
  },

  formTitle: {
    fontSize: '1.375rem',
    fontFamily: 'Golos',
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: '1.625rem',
    color: customColors.text.dark,

    marginBottom: '0.375rem',

    [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
      marginBottom: '0.9375rem',
      lineHeight: '1',

      fontWeight: 600,
      fontSize: '1.875rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
      marginBottom: '0.9375rem',
    },
  },

  formSubtitle: {
    fontFamily: 'Golos',
    fontWeight: 400,
    fontSize: '0.9375rem',
    lineHeight: '1.5625rem',
    letterSpacing: 0,
    color: customColors.text.dark,
    textWrap: 'balance',

    marginBottom: '1rem',

    [`@media (min-width:${breakpointsTheme.breakpoints.values.sm}px)`]: {
      fontSize: '1rem',
      lineHeight: '1.625',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
      marginBottom: '1.0625rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.lg}px)`]: {
      marginBottom: '1.25rem',
    },
  },

  submitButton: {
    width: '100%',
    height: '3.125rem',
    marginTop: '1rem',
    paddingTop: '1rem',
    paddingBottom: '1rem',

    fontWeight: 500,
    fontStyle: 'normal',
    fontSize: '0.9375rem',
    lineHeight: 1.2,
    letterSpacing: 0,
    textTransform: 'none',

    boxShadow: 'none',

    [`@media (min-width:375px)`]: {
      minWidth: '19.6875rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
      minWidth: '33.75rem',
      height: '4.375rem',
      paddingTop: '1.5rem',
      paddingBottom: '1.5rem',
      marginTop: '2.125rem',

      fontWeight: 600,
      fontSize: '1.125rem',
      lineHeight: 1,
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.lg}px)`]: {
      minWidth: '26.375rem',
      maxHeight: '4.375rem',

      paddingTop: '1.5rem',
      paddingBottom: '1.5rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
      maxHeight: '3.875rem',
      paddingTop: '1.25rem',
      paddingBottom: '1.25rem',
      marginTop: '1.25rem',

      fontFamily: 'Golos',
      fontWeight: 600,
      fontSize: '1.125rem',
      lineHeight: 1,
    },
  },

  blockedReason: {
    marginTop: '0.5rem',
    fontFamily: 'Golos',
    fontWeight: 400,
    fontSize: '0.875rem',
    lineHeight: '1.25rem',
    letterSpacing: 0,
    color: customColors.text.primary,
  },

  submitButtonTight: {
    marginTop: '1.0625rem',
    [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
      marginTop: '1.25rem',
    },
  },
};
