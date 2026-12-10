import Box from '@mui/material/Box';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import ERROR_PAGE_MEDIA from '@/components/error-page/config/error-page-media';
import ERROR_PAGE_VARIANTS, {
  ERROR_PAGE_ACTIONS_ID,
} from '@/components/error-page/config/error-page-variants';
import actionStyles from '@/components/error-page/styles/action-styles';
import type { ErrorPageVariantProps } from '@/components/types/error-page';
import ROUTE_PATHS from '@/routes/route-paths';
import UIButton from '@vilnacrm/platform-module/ui/ui-button';

const styles = actionStyles.build();

function RequestAccessButton(): JSX.Element {
  const { t } = useTranslation();

  return (
    <UIButton
      variant="contained"
      aria-disabled="true"
      disableFocusRipple
      sx={[styles.contained, styles.stacked]}
    >
      {t('error_page.actions.request_access')}
    </UIButton>
  );
}

export default function ErrorPageActions({ variant }: ErrorPageVariantProps): JSX.Element {
  const { t } = useTranslation();
  const stacked = useMediaQuery(ERROR_PAGE_MEDIA.mobile);
  const { homeAppearance, requestAccess } = ERROR_PAGE_VARIANTS[variant];
  const home = (
    <UIButton
      to={ROUTE_PATHS.home}
      variant={homeAppearance}
      disableFocusRipple
      sx={[styles[homeAppearance], requestAccess && styles.stacked]}
    >
      {t('error_page.actions.home')}
    </UIButton>
  );
  const request = requestAccess ? <RequestAccessButton /> : null;

  return (
    <Box id={ERROR_PAGE_ACTIONS_ID} sx={styles.row}>
      {stacked ? request : home}
      {stacked ? home : request}
    </Box>
  );
}
