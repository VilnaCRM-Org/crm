import Box from '@mui/material/Box';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import UIFormField from '@/modules/user/components/ui-form-field';

import type { TwoFactorCodeFieldProps } from '../../types/components/profile-form';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';

import styles from './styles';

export default function TwoFactorCodeField({
  name,
  rules,
  busy,
}: TwoFactorCodeFieldProps): JSX.Element {
  const { t } = useTranslation();
  const hintId = `${name}-hint`;

  return (
    <>
      <UIFormField<ProfileFormValues>
        name={name}
        label={t('settings.profile.two_factor_code')}
        placeholder=""
        type="text"
        autoComplete="one-time-code"
        describedBy={hintId}
        rules={rules[name]}
        inputProps={{ readOnly: busy }}
        sx={styles.field}
      />
      <Box component="span" id={hintId} sx={styles.visuallyHidden}>
        {t('settings.profile.two_factor_code_hint')}
      </Box>
    </>
  );
}
