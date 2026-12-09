import UiTypography from '@vilnacrm/ui-toolkit/ui-typography';
import React from 'react';

import type { UITypographyProps } from './types';

function UITypography(props: UITypographyProps): React.ReactElement {
  return React.createElement(UiTypography, { ...props, inheritTheme: true });
}

export default UITypography;
