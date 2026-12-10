import Box from '@mui/material/Box';
import { type JSX, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import UILiveStatus from '@vilnacrm/platform-module/ui/ui-live-status';

import type {
  ProfileLoadAnnouncementsProps,
  ReadyProfileProps,
  UserProfileSettingsProps,
} from '../../types/components/user-profile-settings';
import ProfileForm from '../profile-form';
import ProfileHeader from '../profile-header';

import ProfileLoadError from './profile-load-error';
import ProfileSkeleton from './profile-skeleton';
import styles from './styles';

function ProfileLoadAnnouncements({ status }: ProfileLoadAnnouncementsProps): JSX.Element {
  const { t } = useTranslation();
  const [loadingText, setLoadingText] = useState('');

  useEffect(() => {
    setLoadingText(status === 'loading' ? t('settings.profile.loading') : '');
  }, [status, t]);

  return (
    <>
      <UILiveStatus message={loadingText} />
      <UILiveStatus
        politeness="assertive"
        message={status === 'failed' ? t('settings.profile.load_failed') : ''}
      />
    </>
  );
}

function ReadyProfile({ settings, user }: ReadyProfileProps): JSX.Element {
  return (
    <Box sx={styles.card}>
      <ProfileHeader user={user} adoption={settings.adoption} saveRef={settings.saveRef} />
      <ProfileForm
        user={user}
        adoption={settings.adoption}
        refocus={settings.refocus}
        saveRef={settings.saveRef}
        headingRef={settings.headingRef}
        twoFactorOn={settings.twoFactorOn}
        signOut={settings.signOut}
      />
    </Box>
  );
}

export default function UserProfileSettings(props: UserProfileSettingsProps): JSX.Element {
  const { status, user, refocus } = props;
  return (
    <>
      <ProfileLoadAnnouncements status={status} />
      {status === 'loading' && (
        <Box sx={styles.card}>
          <ProfileSkeleton />
        </Box>
      )}
      {status === 'failed' && (
        <Box sx={styles.card}>
          <ProfileLoadError onRetry={props.retry} focus={refocus} />
        </Box>
      )}
      {status === 'ready' && user && <ReadyProfile settings={props} user={user} />}
    </>
  );
}
