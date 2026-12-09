import Box from '@mui/material/Box';
import SvgIcon from '@mui/material/SvgIcon';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import UILink from '@vilnacrm/crm-platform/ui/ui-link';
import UITypography from '@vilnacrm/crm-platform/ui/ui-typography';

import { ReactComponent as VilnaLogo } from '../../../assets/icons/logo/vilna-logo.svg';

import styles from './styles';

export default function UIFooterContent(): React.ReactElement {
  const { t } = useTranslation();

  return (
    <Box sx={styles.footerDesktopWrapper}>
      <SvgIcon component={VilnaLogo} inheritViewBox sx={styles.footerLogo} />

      <Box sx={styles.uiInfoWrapper}>
        <UILink
          href="/privacy-policy"
          sx={styles.uiLinkTypography}
          aria-label={t('footer.privacy')}
        >
          <UITypography>{t('footer.privacy')}</UITypography>
        </UILink>

        <UILink
          href="/terms-of-use"
          sx={styles.uiLinkTypography}
          aria-label={t('footer.usage_policy')}
        >
          <UITypography>{t('footer.usage_policy')}</UITypography>
        </UILink>
      </Box>
    </Box>
  );
}
