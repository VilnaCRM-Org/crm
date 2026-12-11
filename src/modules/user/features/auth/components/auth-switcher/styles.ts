import formSectionStyles from '@auth/components/form-section/styles';
import { customColors } from '@vilnacrm/platform-module/ui/theme/colors';

export default {
  switcher: {
    ...formSectionStyles.formSwitcherButton,
    '&:link, &:visited': {
      color: customColors.text.secondary,
    },
    '&:focus-visible': {
      outline: `2px solid ${customColors.text.primary}`,
      outlineOffset: '2px',
    },
  },
};
