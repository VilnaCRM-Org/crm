import Box from '@mui/material/Box';
import type { JSX } from 'react';

import type { ErrorBannerProps } from '@/components/types/ui-form';
import styles from '@/components/ui-form/styles';
import UILinkButton from '@/components/ui-link-button';
import useFocusOnMount from '@vilnacrm/crm-platform/hooks/use-focus-on-mount';
import { focusVisibleRing } from '@vilnacrm/crm-platform/ui/theme/focus-ring';
import UITypography from '@vilnacrm/crm-platform/ui/ui-typography';

export default function ErrorBanner({
  error,
  action,
  focusReturn,
  unavailable,
  unavailableReasonId,
}: ErrorBannerProps): JSX.Element | null {
  const focusOnAppear = useFocusOnMount<HTMLElement>();

  if (!error) return null;
  return (
    <Box
      component="section"
      ref={focusOnAppear}
      tabIndex={-1}
      sx={styles.errorBannerFocus}
      onFocus={focusReturn.onFocus}
      onBlur={focusReturn.onBlur}
    >
      <UITypography role="alert" sx={styles.errorText}>
        {error}
      </UITypography>
      {action && (
        <UILinkButton
          onClick={action.onClick}
          unavailable={unavailable}
          describedBy={unavailableReasonId}
          sx={focusVisibleRing}
        >
          {action.label}
        </UILinkButton>
      )}
    </Box>
  );
}
