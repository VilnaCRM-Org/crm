import type { ViewportMap } from 'storybook/viewport';

export const customViewports: ViewportMap = {
  xs: {
    name: 'XS (320)',
    styles: { width: '320px', height: '568px' },
    type: 'mobile',
  },
  sm: {
    name: 'SM (480)',
    styles: { width: '480px', height: '800px' },
    type: 'mobile',
  },
  md: {
    name: 'MD (768)',
    styles: { width: '768px', height: '1024px' },
    type: 'tablet',
  },
  lg: {
    name: 'LG (1024)',
    styles: { width: '1024px', height: '768px' },
    type: 'desktop',
  },
  xl: {
    name: 'XL (1440)',
    styles: { width: '1440px', height: '900px' },
    type: 'desktop',
  },
};

export const initialViewport = { value: 'lg', isRotated: false };
