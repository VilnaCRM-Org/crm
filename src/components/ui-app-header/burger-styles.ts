import { customColors } from '@vilnacrm/platform-module/ui/theme/colors';

import edgeButtonStyles from './edge-button-styles';

export default {
  burger: { ...edgeButtonStyles.target, color: customColors.text.muted },
  glyph: { display: 'block', width: '24px', height: '24px' },
} as const;
