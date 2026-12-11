import { paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';

const forcedColors = { '@media (forced-colors: active)': { color: 'CanvasText' } };

export default {
  success: { color: paletteColors.success.text, ...forcedColors },
  error: { color: paletteColors.error.main, ...forcedColors },
  close: {},
} as const;
