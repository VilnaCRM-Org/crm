import Box from '@mui/material/Box';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import UIFormField from '@/modules/user/components/ui-form-field';
import type { UserEntity } from '@/modules/user/types/user/user-entity';

import useEmailRow from '../../hooks/use-email-row';
import useSectionReveal from '../../hooks/use-section-reveal';
import type {
  EmailFieldProps,
  EmailPendingProps,
  EmailStatusProps,
  FullNameFieldProps,
  PasswordFieldsProps,
  ProfileSectionFieldsProps,
  RevealedSectionFieldsProps,
} from '../../types/components/profile-form';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';
import ChangePassword from '../change-password';

import EmailStatusRow from './email-status-row';
import styles from './styles';
import TwoFactorCodeField from './two-factor-code-field';

const EMAIL_STATUS_ID = 'email-status';
const EMAIL_HINT_ID = 'email-change-hint';
const EMAIL_PENDING_ID = 'email-pending';

function SectionReveal({
  context,
  section,
  rules,
  save,
  onChange,
}: RevealedSectionFieldsProps): JSX.Element | null {
  const { user, twoFactorOn } = context;
  const changed = useSectionReveal({ section, user, changes: save.changes, onChange });
  const asksForCode = twoFactorOn || save.state.codeRequested;

  return changed && section === 'email' && asksForCode ? (
    <TwoFactorCodeField name="emailTwoFactorCode" rules={rules} busy={save.isSubmitting} />
  ) : null;
}

function FullNameField({ rules, busy }: FullNameFieldProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <UIFormField<ProfileFormValues>
      name="fullName"
      label={t('settings.profile.full_name')}
      placeholder={t('sign_up.form.name_input.placeholder')}
      type="text"
      autoComplete="name"
      rules={rules.fullName}
      inputProps={{ readOnly: busy }}
      sx={styles.field}
    />
  );
}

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

function EmailField({ context, rules, busy }: EmailFieldProps): JSX.Element {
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

function PasswordFields({ context, rules, save }: PasswordFieldsProps): JSX.Element {
  const { user, twoFactorOn } = context;
  const firstPassword = save.changes.setsFirstPassword(user);
  const asksForCode = firstPassword && (twoFactorOn || save.state.codeRequested);

  return (
    <>
      <ChangePassword
        key={`password-${save.state.cleared}-${String(firstPassword)}`}
        rules={rules}
        evaluate={rules.evaluate}
        busy={save.isSubmitting}
        firstPassword={firstPassword}
      />
      {asksForCode && (
        <TwoFactorCodeField name="passwordTwoFactorCode" rules={rules} busy={save.isSubmitting} />
      )}
    </>
  );
}

export default function SectionFields(props: ProfileSectionFieldsProps): JSX.Element {
  const { context, section, rules, save, onChange } = props;
  if (section === 'password') return <PasswordFields context={context} rules={rules} save={save} />;
  const busy = save.isSubmitting;

  return (
    <>
      {section === 'fullName' ? (
        <FullNameField rules={rules} busy={busy} />
      ) : (
        <EmailField context={context} rules={rules} busy={busy} />
      )}
      <SectionReveal
        context={context}
        section={section}
        rules={rules}
        save={save}
        onChange={onChange}
      />
    </>
  );
}
