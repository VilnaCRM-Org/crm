import useMediaQuery from '@mui/material/useMediaQuery';

import type { ShellLayout } from '@vilnacrm/platform-module/ui/types';
import breakpointsTheme from '@vilnacrm/platform-module/ui/ui-breakpoints';

const { md, xl } = breakpointsTheme.breakpoints.values;

export default function useShellLayout(): ShellLayout {
  const fromDesktop = useMediaQuery(`(min-width:${xl}px)`, { noSsr: true });
  const fromTablet = useMediaQuery(`(min-width:${md}px)`, { noSsr: true });

  if (fromDesktop) return 'desktop';

  return fromTablet ? 'tablet' : 'mobile';
}
