import type { JSX, MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLinkClickHandler } from 'react-router';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { OpenSettingsLinkProps } from '@auth/types/two-factor/recovery-codes-notice';
import type { RedirectNavigationState } from '@vilnacrm/platform-module/routes';
import UILink from '@vilnacrm/platform-module/ui/ui-link';

import styles from './styles';

const FOCUS_ON_ARRIVAL: RedirectNavigationState = { focusMain: true };

export default function OpenSettingsLink({ onDismiss }: OpenSettingsLinkProps): JSX.Element {
  const { t } = useTranslation();
  const navigate = useLinkClickHandler<HTMLAnchorElement>(USER_ROUTE_PATHS.settings, {
    state: FOCUS_ON_ARRIVAL,
  });
  const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    navigate(event);
    if (event.defaultPrevented) onDismiss();
  };

  return (
    <UILink href={USER_ROUTE_PATHS.settings} onClick={handleClick} sx={styles.link}>
      {t('recovery_codes_notice.open_settings')}
    </UILink>
  );
}
