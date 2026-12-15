import Box from '@mui/material/Box';
import type { JSX } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import UIPasswordField from '@/modules/user/components/ui-password-field';
import UIPasswordPolicyRules from '@/modules/user/components/ui-password-policy-rules';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import useBlurHold from '../../hooks/use-blur-hold';
import type {
  ChangePasswordProps,
  CurrentPasswordProps,
  NewPasswordHintProps,
} from '../../types/components/change-password';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';
import styles from '../profile-form/styles';

import passwordStyles, {
  NEW_PASSWORD_HINT_ID,
  NEW_PASSWORD_RULES_ID,
  RULES_COLLAPSE_DELAY_MS,
} from './styles';

function CurrentPassword({ rules, busy }: CurrentPasswordProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <UIPasswordField<ProfileFormValues>
      name="currentPassword"
      label={t('settings.profile.current_password')}
      placeholder={t('sign_in.form.password_input.placeholder')}
      autoComplete="current-password"
      rules={rules.currentPassword}
      readOnly={busy}
      sx={styles.field}
    />
  );
}

function NewPasswordHint({ firstPassword }: NewPasswordHintProps): JSX.Element {
  const { t } = useTranslation();
  const key = firstPassword
    ? 'settings.profile.first_password_hint'
    : 'settings.profile.new_password_hint';

  return (
    <UITypography id={NEW_PASSWORD_HINT_ID} sx={passwordStyles.hint}>
      {t(key)}
    </UITypography>
  );
}

function NewPassword({ rules, evaluate, busy, firstPassword }: ChangePasswordProps): JSX.Element {
  const { t } = useTranslation();
  const newPassword = useWatch<ProfileFormValues, 'newPassword'>({ name: 'newPassword' });
  const empty = newPassword === '';
  const hold = useBlurHold(RULES_COLLAPSE_DELAY_MS, empty);

  return (
    <Box
      data-empty={empty}
      data-held={hold.held}
      onBlur={hold.onBlur}
      sx={passwordStyles.newPassword}
    >
      <UIPasswordField<ProfileFormValues>
        name="newPassword"
        label={t('settings.profile.new_password')}
        placeholder={t('sign_up.form.password_input.placeholder')}
        autoComplete="new-password"
        describedBy={`${NEW_PASSWORD_HINT_ID} ${NEW_PASSWORD_RULES_ID}`}
        rules={rules.newPassword}
        readOnly={busy}
        sx={styles.field}
      />
      <NewPasswordHint firstPassword={firstPassword} />
      <UIPasswordPolicyRules id={NEW_PASSWORD_RULES_ID} name="newPassword" evaluate={evaluate} />
    </Box>
  );
}

export default function ChangePassword({
  rules,
  evaluate,
  busy,
  firstPassword,
}: ChangePasswordProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      <UITypography component="h2" sx={styles.sectionTitle}>
        {t('settings.profile.sections.password')}
      </UITypography>
      {firstPassword ? (
        <UITypography sx={passwordStyles.firstPasswordNote}>
          {t('settings.profile.first_password_note')}
        </UITypography>
      ) : (
        <CurrentPassword rules={rules} busy={busy} />
      )}
      <NewPassword rules={rules} evaluate={evaluate} busy={busy} firstPassword={firstPassword} />
    </>
  );
}
