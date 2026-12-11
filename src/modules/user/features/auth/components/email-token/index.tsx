import i18n from 'i18next';
import type { JSX } from 'react';

import AuthCard from '@auth/components/auth-card';
import RecoveryPageLayout from '@auth/components/recovery-page-layout';
import en from '@auth/routes/email-token-catalog/i18n/en.json';
import uk from '@auth/routes/email-token-catalog/i18n/uk.json';
import type { EmailTokenAction } from '@auth/types/email-token/email-token-action';
import type { EmailTokenPageProps } from '@auth/types/email-token/view';
import lazyCatalogLoader from '@vilnacrm/platform-module/locale-catalog';

import EmailTokenSection from './email-token-section';

lazyCatalogLoader.register(i18n, { en, uk });

const TITLE_KEYS: Readonly<Record<EmailTokenAction, string>> = {
  confirm_email: 'email_token.page_title.confirm_email',
  confirm_email_change: 'email_token.page_title.confirm_email_change',
  cancel_email_change: 'email_token.page_title.cancel_email_change',
};

export default function EmailTokenPage({ action }: EmailTokenPageProps): JSX.Element {
  return (
    <RecoveryPageLayout titleKey={TITLE_KEYS[action]}>
      <AuthCard variant="recovery">
        <EmailTokenSection action={action} />
      </AuthCard>
    </RecoveryPageLayout>
  );
}
