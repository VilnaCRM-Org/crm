import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import Box from '@mui/material/Box';
import type { JSX } from 'react';

import type { UserAvatarProps } from '../../types/components/user-menu';
import AvatarImage from '../avatar-image';

import styles from './styles';

export default function UserAvatar({ monogram, size, avatarUrl }: UserAvatarProps): JSX.Element {
  const initials = monogram === '' ? <PersonOutlinedIcon sx={styles.glyph[size]} /> : monogram;

  return (
    <Box aria-hidden="true" sx={{ ...styles.avatar.base, ...styles.avatar.sizes[size] }}>
      <AvatarImage src={avatarUrl ?? null} fallback={initials} />
    </Box>
  );
}
