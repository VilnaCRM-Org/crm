import Box from '@mui/material/Box';
import { type JSX, useState } from 'react';

import type { AvatarImageProps } from '../../types/components/profile-header';

import styles from './styles';

export default function AvatarImage({ src, fallback }: AvatarImageProps): JSX.Element {
  const [failed, setFailed] = useState<string | null>(null);

  if (src === null || failed === src) return <>{fallback}</>;

  return (
    <Box component="img" src={src} alt="" sx={styles.image} onError={(): void => setFailed(src)} />
  );
}
