import Box from '@mui/material/Box';
import type { JSX } from 'react';

import styles from './styles';
import type { UIShellContentProps } from './types';

export default function UIShellContent({ children }: UIShellContentProps): JSX.Element {
  return <Box sx={styles.container}>{children}</Box>;
}
