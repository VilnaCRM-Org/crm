import { paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

export const fieldGapMargins = {
  marginBottom: '0.5rem',
  [`@media (min-width:${breakpointsTheme.breakpoints.values.sm}px)`]: {
    marginBottom: '1.125rem',
  },
  [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
    marginBottom: '1.4375rem',
  },
  [`@media (min-width:${breakpointsTheme.breakpoints.values.lg}px)`]: {
    marginBottom: '1.125rem',
  },
  [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
    marginBottom: '1rem',
  },
};

export const formSection = {
  flexGrow: 1,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'flex-start',
  paddingTop: '0.5rem',
  paddingX: '0.375rem',
  paddingBottom: '1.5rem',
  fontFamily: 'Golos',
  backgroundColor: '#FBFBFB',
  [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
    paddingTop: '8.4375rem',
    paddingBottom: '8.4375rem',
  },
  [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
    justifyContent: 'center',
    paddingTop: '3.4375rem',
    paddingBottom: '3.4375rem',
  },
};

export const formWrapper = {
  position: 'relative',
  width: '100%',
  padding: '1.4375rem 1.4375rem 1.375rem',
  margin: '0 auto',
  backgroundColor: paletteColors.background.default,
  border: `1px solid ${paletteColors.border.default}`,
  borderRadius: '16px',
  boxShadow: `0px 7px 40px 0px ${paletteColors.shadow.subtle}`,
  maxWidth: '22.6875rem',
  [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
    maxWidth: '39.5rem',
    paddingTop: '2.625rem',
    paddingLeft: '2.8125rem',
    paddingRight: '2.8125rem',
    paddingBottom: '2.1875rem',
  },
  [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
    maxWidth: '31.375rem',
    padding: '2.125rem 2.4375rem 1.9375rem',
  },
};

export const formWrapperBottomPadding = {
  signIn: {
    paddingBottom: '1.3125rem',
    [`@media (min-width:${breakpointsTheme.breakpoints.values.md}px)`]: {
      paddingBottom: '1.9375rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
      paddingBottom: '2rem',
    },
  },
  signUp: {
    paddingBottom: '1.4375rem',
    [`@media (min-width:${breakpointsTheme.breakpoints.values.lg}px)`]: {
      paddingBottom: '2.125rem',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
      paddingBottom: '1.875rem',
    },
  },
};
