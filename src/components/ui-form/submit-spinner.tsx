import CircularProgress from '@mui/material/CircularProgress';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { JSX } from 'react';

import { paletteColors } from '@vilnacrm/crm-platform/ui/theme/colors';
import breakpointsTheme from '@vilnacrm/crm-platform/ui/ui-breakpoints';

export default function SubmitSpinner(): JSX.Element {
  const isWide = useMediaQuery(breakpointsTheme.breakpoints.up('md'));
  return (
    <CircularProgress
      aria-hidden
      sx={{ color: paletteColors.background.default }}
      thickness={4.5}
      size={isWide ? 40 : 28}
    />
  );
}
