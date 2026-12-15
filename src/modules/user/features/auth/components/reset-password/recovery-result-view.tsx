import Box from '@mui/material/Box';
import { type JSX, useEffect, useState } from 'react';

import formStyles from '@/modules/user/components/ui-form/styles';
import type {
  RecoveryResultActionProps,
  RecoveryResultViewProps,
} from '@auth/types/password-recovery/components';
import useFocusOnMount from '@vilnacrm/platform-module/hooks/use-focus-on-mount';
import UIButton from '@vilnacrm/platform-module/ui/ui-button';
import UITypography from '@vilnacrm/platform-module/ui/ui-typography';

import InCardLink from './in-card-link';
import styles from './styles';

function ResultAction({ action }: RecoveryResultActionProps): JSX.Element {
  if (action.to === undefined) {
    return (
      <UIButton variant="contained" onClick={action.onClick} sx={styles.resultAction}>
        {action.label}
      </UIButton>
    );
  }
  return (
    <InCardLink to={action.to} variant="contained" sx={styles.resultAction}>
      {action.label}
    </InCardLink>
  );
}

export default function RecoveryResultView({
  title,
  body,
  action,
}: RecoveryResultViewProps): JSX.Element {
  const focusOnMount = useFocusOnMount<HTMLElement>();
  const [announcedBody, setAnnouncedBody] = useState('');

  useEffect(() => {
    setAnnouncedBody(body);
  }, [body]);

  return (
    <>
      <UITypography
        component="h1"
        ref={focusOnMount}
        tabIndex={-1}
        sx={[formStyles.formTitle, styles.resultTitle]}
      >
        {title}
      </UITypography>
      <Box role="status" aria-live="polite">
        <UITypography sx={styles.resultBody}>{announcedBody}</UITypography>
      </Box>
      <ResultAction action={action} />
    </>
  );
}
