import Link from '@mui/material/Link';
import type { LinkProps } from '@mui/material/Link';
import type { JSX } from 'react';

import renderWithTheme from '@/components/render-with-theme';
import Theme from '@/components/ui-link/theme';

export default function UILink(props: LinkProps): JSX.Element {
  return renderWithTheme(Theme, Link, props);
}
