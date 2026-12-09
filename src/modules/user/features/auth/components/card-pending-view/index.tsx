import type { JSX } from 'react';

import formStyles from '@/modules/user/components/ui-form/styles';
import recoveryStyles from '@auth/components/reset-password/styles';
import type { CardPendingViewProps } from '@auth/types/email-token/view';
import RouteFallback from '@vilnacrm/crm-platform/ui/route-fallback';
import UITypography from '@vilnacrm/crm-platform/ui/ui-typography';

export default function CardPendingView({ message }: CardPendingViewProps): JSX.Element {
  return (
    <>
      <UITypography component="h1" sx={[formStyles.formTitle, recoveryStyles.resultTitle]}>
        {message}
      </UITypography>
      <RouteFallback minHeight="12rem" message={message} />
    </>
  );
}
