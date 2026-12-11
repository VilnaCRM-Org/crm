import Box from '@mui/material/Box';
import type { JSX } from 'react';

import useFocusOnMount from '@vilnacrm/platform-module/hooks/use-focus-on-mount';
import { focusVisibleRing } from '@vilnacrm/platform-module/ui/theme/focus-ring';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import type { ErrorBannerProps } from '../types/ui-form';
import UILinkButton from '../ui-link-button';

import styles from './styles';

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
