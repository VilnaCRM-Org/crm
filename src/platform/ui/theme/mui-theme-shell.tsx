import { ThemeProvider } from '@mui/material/styles';
import type { JSX } from 'react';

import theme from './theme';
import type { MuiThemeShellProps } from './types/providers';

export default function MuiThemeShell({ children }: MuiThemeShellProps): JSX.Element {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
