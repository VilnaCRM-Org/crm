import { customColors } from '@vilnacrm/platform-module/ui/theme/colors';

import { SETTINGS_TABLET } from '../profile-form/styles';

export const NEW_PASSWORD_HINT_ID = 'new-password-hint';

export const NEW_PASSWORD_RULES_ID = 'new-password-rules';

export const RULES_COLLAPSE_DELAY_MS = 200;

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

export default {
  hint: VISUALLY_HIDDEN,
  firstPasswordNote: {
    margin: '0 0 1rem',
    fontFamily: 'Golos',
    fontSize: '0.9375rem',
    lineHeight: '1.5625rem',
    color: customColors.text.primary,
    [SETTINGS_TABLET]: { marginBottom: '0.8125rem', fontSize: '1.125rem', lineHeight: '1.375rem' },
  },
  newPassword: {
    position: 'relative',
    [`&[data-empty="true"]:not(:focus-within):not([data-held="true"]) #${NEW_PASSWORD_RULES_ID}`]:
      VISUALLY_HIDDEN,
  },
};
