import Box from '@mui/material/Box';
import i18n from 'i18next';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import useRecoveryNoticeMessage from '@auth/hooks/use-recovery-notice-message';
import type { RecoveryCodesNoticeProps } from '@auth/types/two-factor/recovery-codes-notice';
import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';
import UIButton from '@vilnacrm/platform-module/ui/ui-button';
import UIShellContent from '@vilnacrm/platform-module/ui/ui-shell-content';

import en from './i18n/en.json';
import uk from './i18n/uk.json';
import OpenSettingsLink from './open-settings-link';
import styles from './styles';

lazyCatalogLoader.register(i18n, { en, uk });

export default function RecoveryCodesNotice({
  count,
  onDismiss,
}: RecoveryCodesNoticeProps): JSX.Element {
  const { t } = useTranslation();
  const message = useRecoveryNoticeMessage(count);
  const dismiss = (): void => {
    document.querySelector<HTMLElement>('main[tabindex="-1"]')?.focus();
    onDismiss();
  };

  return (
    <UIShellContent>
      <Box sx={styles.notice}>
        <Box role="status" aria-atomic="true" sx={styles.message}>
          {message}
        </Box>
        <Box sx={styles.actions}>
          <OpenSettingsLink onDismiss={onDismiss} />
          <UIButton type="button" variant="outlinedPill" size="small" onClick={dismiss}>
            {t('recovery_codes_notice.dismiss')}
          </UIButton>
        </Box>
      </Box>
    </UIShellContent>
  );
}
