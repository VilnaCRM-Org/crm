import { customColors, paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';

import { cardAnchor, caretShape } from '../ui-bell-notice/styles';

const FORCED_COLORS = '@media (forced-colors: active)';

const white = paletteColors.background.default;

const edge = paletteColors.background.subtle;

const caret = {
  ...caretShape,
  content: '""',
  position: 'absolute',
  top: '-8px',
  left: 'calc(var(--bell-centre-x, 0px) - var(--bell-card-left) - 15px)',
  backgroundColor: edge,
} as const;

export default {
  frame: {
    ...cardAnchor,
    position: 'fixed',
    boxSizing: 'border-box',
    borderRadius: '0.75rem',
    border: `2px solid ${edge}`,
    backgroundColor: white,
    boxShadow: customColors.shell.popoverShadow,
    '&::before': caret,
    '&::after': {
      ...caret,
      top: '-6px',
      backgroundColor: white,
      width: '20px',
      height: '6px',
      left: 'calc(var(--bell-centre-x, 0px) - var(--bell-card-left) - 12px)',
    },
    [FORCED_COLORS]: {
      border: '2px solid CanvasText',
      boxShadow: 'none',
      '&::before': { backgroundColor: 'CanvasText' },
    },
  },
  scroller: {
    maxHeight: 'max(3.125rem, calc(100dvh - 80px))',
    overflowY: 'auto',
    borderRadius: 'inherit',
  },
} as const;
