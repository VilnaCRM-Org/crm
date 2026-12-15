import {
  fieldGapMargins as sharedFieldGapMargins,
  formSection as sharedFormSection,
  formWrapper as sharedFormWrapper,
  formWrapperBottomPadding as sharedFormWrapperBottomPadding,
} from '@/modules/user/components/skeletons/base/auth-form-shared-styles';
import { customColors } from '@vilnacrm/platform-module/ui/theme/colors';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

// Re-exported for existing consumers (form-section/components/styles.ts).
export const fieldGapMargins = sharedFieldGapMargins;

export default {
  formSection: sharedFormSection,
  formWrapper: sharedFormWrapper,
  formWrapperBottomPadding: sharedFormWrapperBottomPadding,
  formSwitcherButton: {
    display: 'block',
    padding: 0,
    margin: '1.4375rem auto 0',

    fontFamily: 'Golos',
    fontWeight: 500,
    fontSize: '0.9375rem',
    fontStyle: 'normal',
    lineHeight: 1.2,
    letterSpacing: 0,
    color: customColors.text.secondary,
    textTransform: 'none',

    [`@media (min-width:${breakpointsTheme.breakpoints.values.lg}px)`]: {
      margin: '2.75rem auto 0',

      fontWeight: 600,
      fontSize: '1.125rem',
      lineHeight: 'normal',
    },
    [`@media (min-width:${breakpointsTheme.breakpoints.values.xl}px)`]: {
      margin: '1.625rem auto 0',

      fontWeight: 500,
      fontSize: '0.9375rem',
      lineHeight: 1.2,
    },
  },
};
