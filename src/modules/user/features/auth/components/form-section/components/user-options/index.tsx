import Box from '@mui/material/Box';
import type { ChangeEvent, JSX } from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import UICheckbox from '@/modules/user/components/ui-checkbox';
import UITextLink from '@/modules/user/components/ui-text-link';
import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import type { SignInDto } from '@/modules/user/types/user/sign-in-dto';

import styles from './styles';

export default function UserOptions(): JSX.Element {
  const { field } = useController<SignInDto, 'rememberMe'>({ name: 'rememberMe' });
  const { t } = useTranslation();

  const handleCheckboxChange = (event: ChangeEvent<HTMLInputElement>): void => {
    field.onChange(event.target.checked);
  };

  return (
    <Box sx={styles.authOptionsWrapper}>
      <UICheckbox
        label={t('sign_in.form.remember_me')}
        checked={field.value === true}
        onChange={handleCheckboxChange}
        sx={styles.rememberMeLabel}
      />

      <UITextLink href={USER_ROUTE_PATHS.passwordRecovery}>
        {t('sign_in.form.forgot_password')}
      </UITextLink>
    </Box>
  );
}
