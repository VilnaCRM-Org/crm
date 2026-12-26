import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import UIFormField from '@/components/ui-form-field';

import useSectionReveal from '../../hooks/use-section-reveal';
import type {
  FullNameFieldProps,
  PasswordFieldsProps,
  ProfileSectionFieldsProps,
  RevealedSectionFieldsProps,
} from '../../types/components/profile-form';
import type { ProfileFormValues } from '../../types/user-profile/profile-form-values';
import ChangePassword from '../change-password';

import EmailField from './email-field';
import styles from './styles';
import TwoFactorCodeField from './two-factor-code-field';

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
