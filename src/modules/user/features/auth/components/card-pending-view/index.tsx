import type { JSX } from 'react';

import formStyles from '@/modules/user/components/ui-form/styles';
import recoveryStyles from '@auth/components/reset-password/styles';
import type { CardPendingViewProps } from '@auth/types/email-token/view';
import RouteFallback from '@vilnacrm/platform-module/ui/route-fallback';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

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
