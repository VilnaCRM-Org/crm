import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';

import CardPendingView from '@auth/components/card-pending-view';
import type { SocialSignInPendingViewProps } from '@auth/types/social-sign-in/pending-view';

// What the social callback page shows while a mutation runs: a visible heading that does not take
// focus (the error view's heading takes it if the attempt fails) and the deferred, politely
// announced spinner every route shows while it loads.
export default function SocialSignInPendingView({
  providerLabel,
}: SocialSignInPendingViewProps): JSX.Element {
  const { t } = useTranslation();

  return <CardPendingView message={t('auth.social.signing_in', { provider: providerLabel })} />;
}
