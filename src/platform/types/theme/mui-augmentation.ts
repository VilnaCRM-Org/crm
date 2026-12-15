import type { CustomColors } from './colors';

declare module '@mui/material/styles' {
  interface Theme {
    customColors: CustomColors;
    customFonts: {
      inter: string;
    };
  }

  interface ThemeOptions {
    customColors?: CustomColors;
    customFonts?: {
      inter?: string;
    };
  }
}

declare module '@mui/material/Button' {
  interface ButtonPropsVariantOverrides {
    outlinedPill: true;
  }
}
