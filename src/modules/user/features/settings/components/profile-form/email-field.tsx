import Box from '@mui/material/Box';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import UIFormField from '@/components/ui-form-field';
import type { UserEntity } from '@/modules/user/types/user/user-entity';

import useEmailRow from '../../hooks/use-email-row';
import type {
  EmailFieldProps,
  EmailPendingProps,
  EmailStatusProps,
} from '../../types/components/profile-form';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';

import EmailStatusRow from './email-status-row';
import styles from './styles';

const EMAIL_STATUS_ID = 'email-status';
const EMAIL_HINT_ID = 'email-change-hint';
const EMAIL_PENDING_ID = 'email-pending';

function EmailNotes({ context, busy }: EmailStatusProps): JSX.Element | null {
  const emailRow = useEmailRow(context, busy);
  const { pendingEmail } = context.user;
  if (emailRow.confirmed && pendingEmail === null) return null;

  return (
    <Box sx={styles.emailRow}>
      {!emailRow.confirmed && (
        <EmailStatusRow
          statusId={EMAIL_STATUS_ID}
          busy={emailRow.busy}
          onResend={emailRow.resend}
        />
      )}
      {pendingEmail !== null && <EmailPending pendingEmail={pendingEmail} />}
    </Box>
  );
}

function EmailPending({ pendingEmail }: EmailPendingProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <Box component="p" id={EMAIL_PENDING_ID} sx={styles.emailPending}>
      {t('settings.profile.email_pending', { email: pendingEmail })}
    </Box>
  );
}

function emailDescription({ confirmed, pendingEmail }: UserEntity): string {
  const ids = [EMAIL_HINT_ID];
  if (!confirmed) ids.push(EMAIL_STATUS_ID);
  if (pendingEmail !== null) ids.push(EMAIL_PENDING_ID);
  return ids.join(' ');
}

export default function EmailField({ context, rules, busy }: EmailFieldProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <>
      <UIFormField<ProfileFormValues>
        name="email"
        label={t('sign_up.form.email_input.label')}
        placeholder={t('sign_up.form.email_input.placeholder')}
        type="email"
        autoComplete="email"
        describedBy={emailDescription(context.user)}
        rules={rules.email}
        inputProps={{ readOnly: busy }}
        sx={styles.field}
      />
      <Box component="span" id={EMAIL_HINT_ID} sx={styles.visuallyHidden}>
        {t('settings.profile.email_change_hint')}
      </Box>
      <EmailNotes context={context} busy={busy} />
    </>
  );
}
