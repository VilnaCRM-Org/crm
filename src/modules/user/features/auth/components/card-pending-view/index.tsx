import type { JSX } from 'react';

import RouteFallback from '@/components/route-fallback';
import formStyles from '@/components/ui-form/styles';
import UITypography from '@/components/ui-typography';
import recoveryStyles from '@auth/components/reset-password/styles';
import type { CardPendingViewProps } from '@auth/types/email-token/view';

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
