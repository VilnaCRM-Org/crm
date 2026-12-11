import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { useLinkClickHandler } from 'react-router';

import type { AuthSwitcherProps } from '@auth/types/auth-switcher';
import UIButton from '@vilnacrm/platform-module/ui/ui-button';

import styles from './styles';

export default function AuthSwitcher({ to, labelKey }: AuthSwitcherProps): JSX.Element {
  const { t } = useTranslation();
  const handleClick = useLinkClickHandler<HTMLButtonElement>(to);

  return (
    <UIButton to={to} onClick={handleClick} disableRipple sx={styles.switcher}>
      {t(labelKey)}
    </UIButton>
  );
}
