import type { JSX } from 'react';

import EmailTokenPage from '@auth/components/email-token';

export default function EmailChangeCancel(): JSX.Element {
  return <EmailTokenPage action="cancel_email_change" />;
}
