import Box from '@mui/material/Box';
import i18n from 'i18next';
import { type JSX, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';

import useTwoFactorStatus from '@/modules/user/hooks/use-two-factor-status';
import usePageTitle from '@vilnacrm/platform-module/hooks/use-page-title';
import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';
import type { ProtectedOutletContext } from '@vilnacrm/platform-module/routes';
import UINotificationOutlet from '@vilnacrm/platform-module/ui/notification-outlet';
import UIShellContent from '@vilnacrm/platform-module/ui/ui-shell-content';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import SettingsGrid from '../../components/settings-grid';
import SocialNetworks from '../../components/social-networks';
import TwoFactorSettings from '../../components/two-factor-settings';
import UserProfileSettings from '../../components/user-profile-settings';
import useProfileLoad from '../../hooks/use-profile-load';
import en from '../../i18n/en.json';
import uk from '../../i18n/uk.json';
import type { ProfileColumnProps, SettingsHeadingProps } from '../../types/routes/user-profile';

import styles from './styles';

lazyCatalogLoader.register(i18n, { en, uk });

function SettingsHeading({ headingRef }: SettingsHeadingProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <Box sx={styles.header}>
      <UITypography component="h1" ref={headingRef} tabIndex={-1} sx={styles.heading}>
        {t('settings.heading')}
      </UITypography>
      <UITypography sx={styles.subtitle}>{t('settings.subtitle')}</UITypography>
    </Box>
  );
}

function ProfileColumn({ load, saveRef, headingRef }: ProfileColumnProps): JSX.Element {
  const { signOut } = useOutletContext<ProtectedOutletContext>();
  const { status } = useTwoFactorStatus();

  return (
    <Box sx={styles.profileColumn}>
      <UserProfileSettings
        status={load.status}
        user={load.user}
        refocus={load.refocus}
        retry={load.retry}
        adoption={load.adoption}
        saveRef={saveRef}
        headingRef={headingRef}
        twoFactorOn={status === 'enabled'}
        signOut={signOut}
      />
      <SocialNetworks returnFocusRef={saveRef} />
    </Box>
  );
}

export default function UserProfile(): JSX.Element {
  usePageTitle('settings.title');
  const load = useProfileLoad();
  const saveRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLElement>(null);

  return (
    <UIShellContent>
      <Box sx={styles.content}>
        <SettingsHeading headingRef={headingRef} />
        <SettingsGrid>
          <ProfileColumn load={load} saveRef={saveRef} headingRef={headingRef} />
          <TwoFactorSettings twoFactorEnabled={load.user?.twoFactorEnabled ?? null} />
        </SettingsGrid>
      </Box>
      <UINotificationOutlet returnFocusRef={saveRef} fallbackFocusRef={headingRef} />
    </UIShellContent>
  );
}
