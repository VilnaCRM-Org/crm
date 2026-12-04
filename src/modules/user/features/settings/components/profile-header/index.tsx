import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import Box from '@mui/material/Box';
import SvgIcon from '@mui/material/SvgIcon';
import { type JSX, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { ReactComponent as EditIcon } from '@/assets/icons/edit-02.svg';

import useAvatarChange from '../../hooks/use-avatar-change';
import useDisplayName from '../../hooks/use-display-name';
import type {
  ProfileHeaderProps,
  ProfileHeaderViewProps,
} from '../../types/components/profile-header';
import AvatarImage from '../avatar-image';

import AvatarControl from './avatar-control';
import styles from './styles';

export { default as AvatarControl } from './avatar-control';

const STATIC_BADGE = (
  <Box aria-hidden="true" sx={styles.badge}>
    <SvgIcon component={EditIcon} inheritViewBox sx={styles.badgeIcon} />
  </Box>
);

export function ProfileHeaderView({
  fullName,
  avatarUrl,
  control = STATIC_BADGE,
}: ProfileHeaderViewProps): JSX.Element {
  const { t } = useTranslation();
  const { displayName, monogram } = useDisplayName(fullName);
  const initials = monogram === '' ? <PersonOutlinedIcon sx={styles.glyph} /> : monogram;

  return (
    <Box sx={styles.header}>
      <Box sx={styles.monogram}>
        <Box aria-hidden="true" sx={styles.face}>
          <AvatarImage src={avatarUrl} fallback={initials} />
        </Box>
        {control}
      </Box>
      <Box sx={styles.text}>
        <Box component="p" id="settings-greeting" sx={styles.greeting}>
          {t('settings.profile.greeting')}
        </Box>
        <Box component="p" sx={styles.name}>
          {displayName}
        </Box>
      </Box>
    </Box>
  );
}

export default function ProfileHeader({
  user,
  adoption,
  saveRef,
}: ProfileHeaderProps): JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const avatar = useAvatarChange({ user, adoption, saveRef, buttonRef });
  const control = (
    <AvatarControl
      hasAvatar={user.avatarUrl !== null}
      busy={avatar.busy}
      accept={avatar.accept}
      onUpload={avatar.upload}
      onRemove={avatar.remove}
      buttonRef={buttonRef}
    />
  );

  return (
    <ProfileHeaderView fullName={user.fullName} avatarUrl={user.avatarUrl} control={control} />
  );
}
