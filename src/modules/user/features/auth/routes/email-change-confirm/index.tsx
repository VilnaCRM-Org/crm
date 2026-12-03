import type { JSX } from 'react';

import EmailTokenPage from '@auth/components/email-token';

export default function EmailChangeConfirm(): JSX.Element {
  return <EmailTokenPage action="confirm_email_change" />;
}
