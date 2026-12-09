import type { JSX } from 'react';

import USER_ROUTE_PATHS from '@/modules/user/lib/route-paths';
import CardPendingView from '@auth/components/card-pending-view';
import CardBackControl from '@auth/components/reset-password/card-back-control';
import RecoveryResultView from '@auth/components/reset-password/recovery-result-view';
import useEmailTokenRun from '@auth/hooks/use-email-token-run';
import useEmailTokenView from '@auth/hooks/use-email-token-view';
import type { EmailTokenSectionProps } from '@auth/types/email-token/view';

export default function EmailTokenSection({ action }: EmailTokenSectionProps): JSX.Element {
  const view = useEmailTokenView(action, useEmailTokenRun(action));

  if (view.status === 'pending') return <CardPendingView message={view.message} />;
  return (
    <>
      {view.back && <CardBackControl to={USER_ROUTE_PATHS.signIn} />}
      <RecoveryResultView title={view.title} body={view.body} action={view.action} />
    </>
  );
}
